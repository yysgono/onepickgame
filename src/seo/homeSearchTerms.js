const copy = require('./homeSearchCopy.json');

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

function popularTerms(rows, lang) {
  const terms = new Map();
  for (const row of rows) {
    if (!row || (row.language && row.language !== lang)) continue;
    const name = searchTerm(typeof row === 'string' ? row : row.query ?? row.keyword ?? row.search_query ?? row.search_term ?? row.term);
    if (!name) continue;
    const count = row.search_count ?? row.count ?? row.total_count ?? row.cnt ?? row.total;
    // Only use known public topics if the ranking omits counts.
    const key = name.toLowerCase();
    const topic = copy[lang].topics.find(word => word.toLowerCase() === key);
    if (count == null && !topic) continue;
    if (count != null && (!Number.isFinite(Number(count)) || Number(count) < 3)) continue;
    if (!terms.has(key)) terms.set(key, topic || name);
    if (terms.size === 5) break;
  }
  return [...terms.values()];
}

function searchSuggestions(lang, popular) {
  const words = copy[lang];
  if (popular?.length) return {label: words.popular, terms: popular};
  return {label: words.recommended, terms: words.topics};
}

module.exports = {searchTerm, popularTerms, searchSuggestions};
