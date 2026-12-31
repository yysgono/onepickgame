const publicCardRead = require('../utils/publicCardRead');
const home = require('./platformModes');
const KINDS = home.MODES.map(mode => mode.kind);

function valid(value, lang) {
  return value?.version === home.VERSION && value.lang === lang && Array.isArray(value.groups) && value.groups.length === KINDS.length &&
    value.groups.every((group, i) => group?.kind === KINDS[i] && Array.isArray(group.rows) && typeof group.hasMore === 'boolean' && Number.isSafeInteger(group.nextOffset) && group.nextOffset >= 0);
}
// An older cached home can still contain the same five groups in the
// previous order. Reuse their rows by kind instead of requesting them again.
function ordered(value, lang) {
  if (valid(value, lang)) return value;
  if (!Array.isArray(value?.groups) || value.groups.length !== KINDS.length) return null;
  const groups = KINDS.map(kind => value.groups.find(group => group?.kind === kind));
  const result = Object.assign({}, value, {groups});
  return valid(result, lang) ? result : null;
}
const empty = home.empty;

// This cache belongs to one browser document. Read its embedded page once,
// never on remount. Keep first pages only, without expanded carousel state.
function firstPages(embedded, now = () => Date.now()) {
  const pages = new Map();
  const ttl = 180000;
  function remember(data) {
    pages.delete(data.lang);
    pages.set(data.lang, {data, savedAt: now()});
    if (pages.size > 3) pages.delete(pages.keys().next().value);
  }
  const initial = embedded && ordered(embedded, embedded.lang);
  if (initial) remember(initial);
  return {
    read(lang) {
      const page = pages.get(lang);
      if (!page) return {data: null, fresh: false};
      const age = now() - page.savedAt;
      return {data: page.data, fresh: age >= 0 && age < ttl};
    },
    save(lang, data) {
      if (valid(data, lang) && !data.groups.some(group => group.unavailable)) remember(data);
    }
  };
}

// A failed section can still show the last usable cards and its retry control.
// A successful empty section really is empty, even when it previously had rows.
function retainUnavailable(data, previous) {
  if (!data.groups.some(group => group.unavailable)) return data;
  const last = valid(previous, data.lang) ? previous : null;
  const groups = data.groups.map((group, index) => {
    if (!group.unavailable) return group;
    const old = last?.groups[index];
    // A failed ranking can still have default cards, but its order and
    // pagination offset cannot be used until the section recovers.
    return Object.assign({}, old?.rows.length ? old : group, {unavailable: true, hasMore: false});
  });
  return Object.assign({}, last, data, {groups});
}

function merge(primary, fallback, lang) {
  const data = empty(lang);
  if (primary?.featuredLinks) data.featuredLinks = primary.featuredLinks;
  if (primary?.ninePicks) data.ninePicks = primary.ninePicks;
  if (primary?.recentGames) data.recentGames = primary.recentGames;
  if (primary?.popularSearches) data.popularSearches = primary.popularSearches;
  data.groups = data.groups.map((missing, i) => {
    const first = primary?.groups[i], second = fallback?.groups[i];
    if (first && !first.unavailable) return first;
    if (second && (!second.unavailable || !first?.rows.length)) return second;
    return first || second || missing;
  });
  return data;
}
function abortError() { const error = new Error('Home request cancelled'); error.name = 'AbortError'; return error; }
async function load({ lang, initial, fetch: fetcher, readPublic, signal, refresh = false, timeoutMs = 11000, kind = '', offset = 0, limit = home.LIMIT }) {
  let data = ordered(initial, lang);
  if (signal?.aborted) throw abortError();
  if (!data) {
    const controller = new AbortController(), abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, timeoutMs);
    try {
      const query = new URLSearchParams({lang});
      if(kind){query.set('kind',kind);query.set('offset',String(offset));query.set('limit',String(limit));}
      const result = await publicCardRead(fetcher, '/api/platform-home?' + query, {
        signal: controller.signal, refresh,
        // First pages already have their own cache. Ignore placeholder siblings.
        reusable: value => Boolean(kind && ordered(value, lang)?.groups.some(group =>
          group.kind === kind && !group.unavailable && (!group.hasMore || group.nextOffset > offset)))
      });
      data = ordered(result, lang);
    } catch { /* A missing API or HTML response in CRA development must use the public reader. */ }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
  }
  if (signal?.aborted) throw abortError();
  if (!data || data.groups.some(group => group.unavailable)) {
    const missing = data?.groups.filter(group => group.unavailable) || [];
    if (!kind && missing.length && missing.length < KINDS.length) {
      // An isolated page also contains empty placeholders for its siblings.
      // Only accept the requested section, even if another section failed too.
      const recovered = empty(lang);
      await Promise.all(missing.map(async group => {
        const options = {lang, kind: group.kind, offset, limit, refresh};
        try {
          const result = initial && refresh
            ? await load(Object.assign({}, options, {fetch: fetcher, readPublic, timeoutMs, signal}))
            : ordered(await readPublic(lang, options), lang);
          const index = KINDS.indexOf(group.kind);
          if (result) recovered.groups[index] = result.groups[index];
        } catch { /* Leave the retry available for just this section. */ }
      }));
      data = merge(data, recovered, lang);
    } else {
      try {
        const fallback = ordered(await readPublic(lang, { refresh, kind, offset, limit }), lang);
        if (fallback) data = merge(data, fallback, lang);
      } catch { /* Keep failed sections retryable. */ }
    }
  }
  if (signal?.aborted) throw abortError();
  return data || empty(lang);
}
module.exports = { valid, ordered, empty, merge, load, firstPages, retainUnavailable };
