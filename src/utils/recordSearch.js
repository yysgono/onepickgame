import { supabase } from './supabaseClient';
import { rankingKey, searchTerm } from '../seo/homeSearchTerms';
import { LANGUAGES } from '../seo/sitePaths';

const cooldown = 30 * 60 * 1000;
const sweepInterval = 5 * 60 * 1000;
const pending = new Set();
const unsaved = new Map();
let nextSweep = 0;

function isSearchKey(key) {
  // Home has no game prefix. Only accept keys our search normalizer can produce.
  const match = /^onepick_search_(?:(?:worldcup|tier|quiz|nine|random)_)?([a-z]{2})_([^_]+)$/.exec(key);
  if (!match || !LANGUAGES.includes(match[1]) || match[2].length > 32 * 9) return false;
  try {
    const term = searchTerm(decodeURIComponent(match[2]));
    return term && encodeURIComponent(rankingKey(term, match[1])) === match[2];
  } catch {
    return false;
  }
}

function isExpired(stamp, now) {
  // Keys written by recordSearch contain a decimal Date.now() in milliseconds.
  return /^[1-9]\d{12}$/.test(stamp) && now - Number(stamp) >= cooldown;
}

function removeExpired(now) {
  for (const [key, until] of unsaved) {
    if (until <= now) unsaved.delete(key);
  }
  try {
    // Snapshot names first. Removing items can reorder storage indexes.
    const keys = [];
    for (let i = 0, n = localStorage.length; i < n; i++) {
      const key = localStorage.key(i);
      if (isSearchKey(key)) keys.push(key);
    }
    for (const key of keys) {
      const stamp = localStorage.getItem(key);
      if (isExpired(stamp, now) && localStorage.getItem(key) === stamp) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Scanning may be restricted even when individual keys are accessible.
  }
}

// One idle pass for returning visitors. No listeners or recurring timers.
if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
  window.requestIdleCallback(() => {
    if (!nextSweep) removeExpired(Date.now());
  });
}

export async function recordSearch(value, lang, game) {
  const query = searchTerm(value).toLowerCase();
  if (!query) return;
  const scope = game ? game + '_' : '';
  const key = 'onepick_search_' + scope + lang + '_' + encodeURIComponent(rankingKey(query, lang));
  if (!isSearchKey(key)) return;
  const now = Date.now();
  if (now >= nextSweep) {
    nextSweep = now + sweepInterval;
    removeExpired(now);
  }
  if (pending.has(key) || unsaved.get(key) > now) return;
  pending.add(key);
  try {
    const stamp = localStorage.getItem(key);
    if (stamp !== null && !isExpired(stamp, now)) return;
    const params = {p_query: query, p_language: lang};
    // The original home RPC only supports the first 16 locales.
    const scoped = game || ['it', 'pl', 'nl', 'cs'].includes(lang);
    const {error} = scoped
      ? await supabase.rpc('record_game_search', {...params, p_game: game || 'home'})
      : await supabase.rpc('record_search', params);
    if (!error) {
      const savedAt = Date.now();
      try {
        localStorage.setItem(key, String(savedAt));
      } catch {
        // A full storage quota must not double count a successful RPC in this tab.
        unsaved.set(key, savedAt + cooldown);
      }
    }
  } catch {
    // Searches continue even when storage or statistics are unavailable.
  } finally {
    pending.delete(key);
  }
}
