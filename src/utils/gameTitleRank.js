// A word is delimited by the edge of the title, whitespace or Unicode punctuation.
// Combining marks stay attached to their letters. Treat the query as literal text.
const separator = /^[\p{P}\s\u200b]$/u;
function normalizeTitle(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[\s\u200b]+/gu, ' ').trim();
}
function gameTitleRank(title, term) {
  const text = normalizeTitle(title);
  const query = normalizeTitle(term);
  if (!query) return 0;
  let position = text.indexOf(query);
  if (position < 0) return text.replace(/ /g, '').includes(query.replace(/ /g, '')) ? 1 : 0;
  while (position >= 0) {
    const end = position + query.length;
    const before = position === 0 || separator.test(Array.from(text.slice(0, position)).pop());
    const after = end === text.length || separator.test(String.fromCodePoint(text.codePointAt(end)));
    if (before && after) return 2;
    position = text.indexOf(query, position + 1);
  }
  return 1;
}
module.exports = {gameTitleRank, normalizeTitle};
