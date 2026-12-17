// Only re-order the opening page. Newly paged popular rows must not move
// cards the reader has already scrolled past, even if the pools overlap.
function mixQuizCards(popular, featured = [], latest = [], size = 10) {
  const opening = popular.slice(0, size);
  const pools = [opening, featured, latest];
  const chosen = [];
  const used = new Set();
  const topics = new Set();
  function available(row) {
    return row?.id && !used.has(String(row.id));
  }
  for (const index of [0, 1, 2, 0, 2, 0, 1, 0, 2, 0].slice(0, size)) {
    const pool = pools[index];
    const last = chosen[chosen.length - 1];
    const item = pool.find(row => available(row) && !topics.has(row.category))
      || pool.find(row => available(row) && row.category !== last?.category)
      || pool.find(available)
      || pools.map(list => list.find(available)).find(Boolean);
    if (!item) break;
    used.add(String(item.id));
    topics.add(item.category);
    chosen.push(item);
  }
  // Include any displaced entries; never skip an item at the next page boundary.
  for (const row of [...popular, ...featured, ...latest]) {
    if (!available(row)) continue;
    used.add(String(row.id));
    chosen.push(row);
  }
  return chosen;
}

module.exports = {mixQuizCards};
