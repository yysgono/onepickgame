const { CATEGORY_KEYS } = require('./src/seo/categorySeo.js');
const { worldcupTitle } = require('./src/utils/contentTitle.js');
const { PAGE_SIZE, POPULAR_SIZE } = require('./src/seo/worldcupDirectory.js');

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const categories = new Set(Object.values(CATEGORY_KEYS));

// Reserve the first six slots for the overall leaders, then give each category
// a turn. Every subsequent page continues the same ranking without repeats.
function rankCups(rows, plays) {
  const ranked = rows.map(row => ({
    id: row.id,
    category: categories.has(row.category) ? row.category : 'etc',
    plays: plays ? Number(plays.get(row.id) || 0) : null
  })).sort((a,b) => b.plays - a.plays);
  const first = new Set(ranked.slice(0, POPULAR_SIZE));
  const groups = new Map();
  for (const row of ranked.slice(POPULAR_SIZE)) {
    if (!groups.has(row.category)) groups.set(row.category, []);
    groups.get(row.category).push(row);
  }
  for (let i = 0; first.size < Math.min(ranked.length, PAGE_SIZE); i++) {
    for (const group of groups.values()) {
      if (group[i]) first.add(group[i]);
      if (first.size === PAGE_SIZE) break;
    }
  }
  return [...first, ...ranked.filter(row => !first.has(row))];
}

// Use the already computed card leaders. Only look up names for those candidates,
// never load the games' candidate arrays or an individual participant's identity.
async function loadLeaders(client, ids) {
  const signal = AbortSignal.timeout(1200);
  const {data, error} = await client.from('worldcup_card_previews')
    .select('cup_id,top_stats').in('cup_id', ids).abortSignal(signal);
  if (error) throw error;
  const winners = new Map();
  for (const row of data) {
    const winner = row.top_stats?.[0];
    if (UUID.test(winner?.candidate_id) && Number(winner.win_count) > 0) {
      winners.set(row.cup_id, winner);
    }
  }
  const result = new Map();
  if (!winners.size) return result;
  const names = await client.from('winner_stats').select('cup_id,candidate_id,name')
    .in('cup_id', [...winners.keys()])
    .in('candidate_id', [...winners.values()].map(row => row.candidate_id))
    .gt('win_count', 0).order('created_at', {ascending:false}).limit(1000).abortSignal(signal);
  if (names.error) throw names.error;
  for (const row of names.data) {
    const winner = winners.get(row.cup_id);
    if (winner?.candidate_id !== row.candidate_id || result.has(row.cup_id)) continue;
    const name = typeof row.name === 'string' && row.name.trim();
    if (name) result.set(row.cup_id, {name, wins: Number(winner.win_count)});
  }
  return result;
}

function createDirectory({client, read, loadPlayCounts, makeCache, now}) {
  // Keys are page numbers, shared across all locales. Only IDs and categories
  // are needed for ranking. Fetch translations for the requested slice only.
  const index = makeCache(now, 1, 300000);
  const pages = makeCache(now, 24, 300000, page => page.items.length > 0, 600000);

  async function loadIndex() {
    const signal = AbortSignal.timeout(5500);
    const ids = new Map();
    const batch = 1000;
    let cursor;
    do {
      const rows = await read('worldcup', 'id,category,created_at', query => {
        if (cursor) query = query.lt('id', cursor);
        return query.order('id', {ascending:false}).limit(batch);
      }, signal);
      for (const row of rows) ids.set(row.id, row);
      if (rows.length < batch) break;
      const next = rows[rows.length-1].id;
      if (!next || (cursor && next >= cursor)) throw Error('INVALID_DIRECTORY_CURSOR');
      cursor = next;
    } while (true);
    return [...ids.values()].sort((a,b) => String(b.created_at).localeCompare(String(a.created_at)));
  }

  async function loadPage(page) {
    const deadline = AbortSignal.timeout(8500);
    const ranked = await index('all', async () => {
      const [rows, plays] = await Promise.all([loadIndex(), loadPlayCounts('worldcup', 5500).catch(() => null)]);
      return rankCups(rows, plays);
    });
    const start = (page - 1) * PAGE_SIZE;
    const slice = ranked.slice(start, start + PAGE_SIZE);
    const total = ranked.length;
    if (!slice.length) return {total, items: []};
    const [titles, leaders] = await Promise.all([
      read('worldcup', 'id,title,title_translations,original_language',
        query => query.in('id', slice.map(row => row.id)).limit(PAGE_SIZE), deadline),
      page === 1
        ? loadLeaders(client, slice.slice(0, POPULAR_SIZE).map(row => row.id)).catch(() => new Map())
        : new Map()
    ]);
    const byId = new Map(titles.map(row => [row.id, row]));
    const items = slice.filter(row => byId.has(row.id)).map(row => ({
      ...row, source: byId.get(row.id), leader: leaders.get(row.id)
    }));
    return {total, items};
  }

  return async function directory(lang, page) {
    const {total, items} = await pages(page, () => loadPage(page));
    return {lang, page, total, items: items.map(({source, ...row}) => ({
      ...row, title: worldcupTitle(source, lang)
    })).filter(row => row.title)};
  };
}

module.exports = {createDirectory, rankCups};
