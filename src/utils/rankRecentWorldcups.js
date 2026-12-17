// Re-rank only public recent plays. Keep recency as the tie-breaker.
const generic = new Set([
  '이상형', '월드컵', '월드컵은', '랭킹', '고르기', '최애', '최고의', '순위',
  'pick', 'your', 'favorite', 'favourite', 'the', 'of', 'bracket', 'world', 'cup',
  'トーナメント', '二选一',
]);

function keywords(title) {
  return new Set(String(title || '').normalize('NFKC').toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(token => token.length > 1 && !generic.has(token)));
}

function rankRecentWorldcups(recent, {id, category, currentTitle, lang}) {
  const terms = keywords(currentTitle);
  const seen = new Set([String(id)]);
  const ranked = [];
  for (const row of recent) {
    if (!row?.id || seen.has(String(row.id))) continue;
    seen.add(String(row.id));
    const tokens = keywords(row.title_translations?.[lang] || row.title);
    let hits = 0;
    for (const term of tokens) if (terms.has(term)) hits++;
    const overlap = hits / Math.max(1, terms.size + tokens.size - hits);
    const score = (category && row.category === category ? 1 : 0) + 2 * overlap;
    ranked.push({row, score});
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, 4).map(entry => entry.row);
}

module.exports = {rankRecentWorldcups};
