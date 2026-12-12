import { createClient } from '@supabase/supabase-js';
import paths from '../seo/sitePaths';
import config from './publicSupabaseConfig';

const storageKey = 'onepick.password-recovery';
const lifetime = 15 * 60 * 1000;

function clearRecovery() {
  try { window.sessionStorage.removeItem(storageKey); } catch {}
}

function rememberedLanguage() {
  try { return paths.language(window.localStorage.getItem('onepickgame_lang')); }
  catch { return paths.DEFAULT_LANGUAGE; }
}

// Read a link once, before the usual login client or router sees the URL.
// The history marker lets only a reload of this entry resume the form.
function readLink() {
  if (typeof window === 'undefined') return null;
  const { location, history } = window;
  const route = location.pathname.replace(/\/+$/, '') || '/';
  const reset = /^\/(?:([a-z]{2})\/)?reset-password$/.exec(route);
  const legacy = paths.isSiteHome(route) || route === '/auth/callback';
  // Keep credentials only while the reset document is active in this tab.
  if (!reset && !legacy) {
    clearRecovery();
    return null;
  }
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const type = hash.get('type') || query.get('type');
  if (!reset && type !== 'recovery') {
    clearRecovery();
    return null;
  }

  const locale = reset ? reset[1] : paths.isSiteHome(route) && route.slice(1);
  const lang = locale ? paths.language(locale) : rememberedLanguage();
  const cleanPath = '/' + lang + '/reset-password';
  if (reset && history.state?.passwordRecovery && !location.search && !location.hash) {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(storageKey));
      if (saved?.entry === history.state.passwordRecovery && saved.until > Date.now()) {
        return { lang, ...saved };
      }
    } catch {}
  }
  clearRecovery();
  const entry = Array.from(window.crypto.getRandomValues(new Uint32Array(4))).join('-');
  history.replaceState({passwordRecovery: entry}, '', cleanPath);
  if (type !== 'recovery' || hash.has('error') || query.has('error') ||
      hash.has('error_code') || query.has('error_code')) return { lang };
  const tokenHash = query.get('token_hash') || hash.get('token_hash');
  const access = hash.get('access_token');
  const refresh = hash.get('refresh_token');
  if (tokenHash && !access && !refresh) return { lang, entry, tokenHash };
  if (access && refresh && !tokenHash) return { lang, entry, access, refresh };
  return { lang };
}

let link = readLink();
export const recoveryLanguage = link?.lang;

export async function requestPasswordReset(auth, email, lang) {
  const path = '/' + paths.language(lang) + '/reset-password';
  try {
    return await auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + path });
  } catch {
    return { error: true };
  }
}

let auth;
let until = 0;
let pending;
function invalidate() {
  link = null;
  until = 0;
  clearRecovery();
  const client = auth;
  auth = null;
  if (client) client.signOut({scope: 'local'}).catch(() => {});
  return 'invalid';
}

export function watchRecoveryExpiry(onExpired) {
  function expire() {
    if (until && Date.now() >= until) {
      invalidate();
      onExpired();
    }
  }
  const timer = window.setTimeout(expire, Math.max(0, until - Date.now()));
  window.addEventListener('pageshow', expire);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener('pageshow', expire);
  };
}

function temporary(error) {
  return !error.status || error.status >= 500 || error.status === 429;
}

async function verify() {
  if (!link?.entry || (link.until && Date.now() >= link.until)) return invalidate();
  try {
    // Never use the visitor's regular session for changing the password.
    if (!auth) {
      auth = createClient(config.url, config.key, {
        auth: { storageKey, persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      }).auth;
    }
    const {data, error} = link.tokenHash
      ? await auth.verifyOtp({ type: 'recovery', token_hash: link.tokenHash })
      : await auth.setSession({ access_token: link.access, refresh_token: link.refresh });
    if (error) return temporary(error) ? 'retry' : invalidate();
    const session = data?.session;
    if (!session?.user?.id || !session.access_token || !session.refresh_token) return invalidate();
    until = Math.min(link.until || Date.now() + lifetime, session.expires_at * 1000);
    if (!Number.isFinite(until) || until <= Date.now()) return invalidate();
    link = {entry: link.entry, until, access: session.access_token, refresh: session.refresh_token};
    try { window.sessionStorage.setItem(storageKey, JSON.stringify(link)); } catch {}
    return 'ready';
  } catch { return 'retry'; }
}

export function verifyRecovery() {
  if (!pending) pending = verify().finally(() => { pending = null; });
  return pending;
}

export async function changeRecoveredPassword(password) {
  if (!auth || Date.now() >= until) return invalidate();
  try {
    const {data, error} = await auth.updateUser({password});
    if (error) {
      if (['weak_password', 'same_password'].includes(error.code)) return 'different';
      if (error.status === 401 || error.status === 403 ||
          ['session_not_found','session_expired','bad_jwt'].includes(error.code)) return invalidate();
      return 'failed';
    }
    if (!data?.user?.id) return 'failed';
    invalidate();
    return 'done';
  } catch { return 'failed'; }
}
