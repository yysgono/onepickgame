const {adultText} = require('./homeExposure');
const copy = require('./homeSearchCopy.json');
const INITIAL_TERMS = 7;
const RANKING_LIMIT = 14;
const HOME_LIMIT = 20;

// Native Unicode classes keep the full character tables out of the initial bundle.
let wordPattern;
try {
  wordPattern = new RegExp("^(?=.*\\p{L})[\\p{L}\\p{M}\\p{N} '&+#-]+$", 'u');
} catch {
  // On older browsers, keep searching available and skip statistics.
}

// Match the same text and cooldown keys used by the bracket search.
function searchTerm(value) {
  if (typeof value !== 'string') return '';
  const term = value.normalize('NFKC').replace(/\s+/g, ' ').trim().replace(/^#+/, '').trim();
  if (!term || term.length > 32 || !wordPattern?.test(term)) return '';
  if (term.replace(/\D/g, '').length > 5) return '';
  return term;
}

// Keys are for ranking, deduplication and the per-browser cooldown only.
// Do not strip spaces from arbitrary queries before running a search.
function rankingKey(value, lang) {
  const key = value.trim().toLowerCase();
  return lang === 'ko' && /[가-힣]/.test(key) ? key.replace(/\s+/g, '') : key;
}

// Use the same lookup for both spellings of this show. Leave free text intact.
function searchLabel(value, lang) {
  return lang === 'ko' && rankingKey(value, lang) === '나는솔로' ? '나는 솔로' : value;
}

function popularTerms(rows, lang, limit = RANKING_LIMIT) {
  const terms = new Map();
  for (const row of rows) {
    if (!row || (row.language && row.language !== lang)) continue;
    const name = searchTerm(typeof row === 'string' ? row : row.query ?? row.keyword ?? row.search_query ?? row.search_term ?? row.term);
    if (!name || adultText(name)) continue;
    const count = row.search_count ?? row.count ?? row.total_count ?? row.cnt ?? row.total;
    // Only use known public topics if the ranking omits counts.
    const key = rankingKey(name, lang);
    if (lang === 'ko' && adultText(key)) continue;
    const topic = copy[lang].topics.find(word => rankingKey(word, lang) === key);
    if (count == null && !topic) continue;
    if (count != null && (!Number.isFinite(Number(count)) || Number(count) < 3)) continue;
    const current = terms.get(key) || {name: searchLabel(topic || name, lang), count: 0};
    current.count += Number(count ?? 0);
    terms.set(key, current);
  }
  // Preserve the RPC's ordering for ties and legacy responses without counts.
  return [...terms.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(term => term.name);
}

function searchSuggestions(lang, popular = [], siteWide = [], limit = RANKING_LIMIT) {
  const words = copy[lang];
  const terms = [];
  const seen = new Set();
  const ranked = popular?.some(word => !adultText(word)) || false;

  // Only the first list has ranks for this page. Fill spare slots without
  // counting site-wide suggestions or editorial picks as local search hits.
  for (const list of [popular, siteWide, words.topics]) {
    for (const raw of list || []) {
      if (terms.length === limit) break;
      const word = searchLabel(raw, lang);
      const normalized = word.normalize('NFKC');
      const key = rankingKey(normalized, lang);
      if (!key || adultText(normalized) || (lang === 'ko' && adultText(key)) || seen.has(key)) continue;
      seen.add(key);
      const suggested = ranked && list !== popular;
      terms.push({
        word,
        marker: suggested ? '★' : ranked ? String(terms.length + 1) : '',
        title: suggested ? words.recommended + ' · ' + word : word,
      });
    }
  }
  return {label: ranked ? words.popular : words.recommended, terms, ranked};
}

function homeSuggestions(lang, popular) {
  return searchSuggestions(lang, popular, [], HOME_LIMIT);
}

module.exports = {INITIAL_TERMS, HOME_LIMIT, homeSuggestions, rankingKey, searchLabel, searchTerm, popularTerms, searchSuggestions};
