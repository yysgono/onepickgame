const {showCup} = require('./src/seo/homeExposure');
const collections = require('./worldcup-collections.json');
const { CATEGORY_KEYS } = require('./src/seo/categorySeo.js');
const { worldcupTitle } = require('./src/utils/contentTitle.js');
const { PAGE_SIZE, POPULAR_SIZE, PREVIEW_SIZE } = require('./src/seo/worldcupDirectory.js');

// Read a bounded reserve in the same queries so a filtered card can be replaced.
const chartPool = PREVIEW_SIZE * 2;
const mediaRoot = require('./src/utils/publicSupabaseConfig.js').url + '/storage/v1/object/public/';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const categories = new Set(Object.values(CATEGORY_KEYS));

// Both sort orders use the same public snapshot. Break ties deterministically
// so two requests for adjacent pages cannot shuffle equally ranked games.
function orderedCups(rows, plays) {
  const latest = rows.map(row => ({
    id: row.id,
    category: categories.has(row.category) ? row.category : 'etc',
    plays: plays ? Number(plays.get(row.id) || 0) : null
  }));
  const popular = [...latest].sort((a, b) => b.plays - a.plays);
  return {latest, popular};
}

// Use the already computed card leaders. Only look up names for those candidates,
// never load the games' candidate arrays or an individual participant's identity.
async function loadLeaders(client, ids, leaderIds) {
  const signal = AbortSignal.timeout(1200);
  const {data, error} = await client.from('worldcup_card_previews')
    .select('cup_id,top_stats,image_urls').in('cup_id', ids).abortSignal(signal);
  if (error) throw error;
  const winners = new Map();
  const result = new Map();
  for (const row of data) {
    // Reuse the existing public cover URL. Avoid video, animation and third-party hosts.
    const image = row.image_urls?.[0];
    if (typeof image === 'string' && image.startsWith(mediaRoot) && /\.(webp|avif|jpe?g|png)$/i.test(image)) {
      result.set(row.cup_id, {image});
    }
    const winner = row.top_stats?.[0];
    if (leaderIds.has(row.cup_id) && UUID.test(winner?.candidate_id) && Number(winner.win_count) > 0) {
      winners.set(row.cup_id, winner);
    }
  }
  if (!winners.size) return result;
  const names = await client.from('winner_stats').select('cup_id,candidate_id,name')
    .in('cup_id', [...winners.keys()])
    .in('candidate_id', [...winners.values()].map(row => row.candidate_id))
    .gt('win_count', 0).order('created_at', {ascending:false}).limit(1000).abortSignal(signal);
  if (names.error) return result;
  for (const row of names.data) {
    const winner = winners.get(row.cup_id);
    if (winner?.candidate_id !== row.candidate_id || result.get(row.cup_id)?.leader) continue;
    const name = typeof row.name === 'string' && row.name.trim();
    if (name) result.set(row.cup_id, {...result.get(row.cup_id), leader:{name, wins: Number(winner.win_count)}});
  }
  return result;
}

function createDirectory({client, read, loadPlayCounts, makeCache, now}) {
  // The preview, sort orders and languages share the ranking cache. Keep the
  // existing bound on cached detail pages, including both sort orders.
  const index = makeCache(now, 1, 300000);
  const leaders = makeCache(now, 8, 300000);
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
    return [...ids.values()].sort((a,b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || '')) ||
      b.id.localeCompare(a.id));
  }

  function snapshot() {
    return index('all', async () => {
      const [rows, plays] = await Promise.all([loadIndex(), loadPlayCounts('worldcup', 5500).catch(() => null)]);
      return orderedCups(rows, plays);
    });
  }

  async function charts() {
    const {data, error} = await client.rpc('get_worldcup_home_charts')
      .abortSignal(AbortSignal.timeout(1200));
    if (error || !Array.isArray(data?.rising)) throw Error('CHARTS_UNAVAILABLE');
    return {rising:data.rising, last24h:Array.isArray(data.last24h) ? data.last24h : undefined};
  }

  async function loadPage(page, sort, preview, topic) {
    const deadline = AbortSignal.timeout(8500);
    const [orders, activity] = await Promise.all([
      snapshot(), preview ? charts().catch(() => ({})) : {}
    ]);
    const ranked = topic ? orders.popular.filter(row => collections[topic].includes(row.id)) : orders[sort];
    const start = (page - 1) * PAGE_SIZE;
    const slice = ranked.slice(start, start + (preview ? chartPool : PAGE_SIZE));
    const total = ranked.length;
    if (!slice.length) return {total, items: []};
    const recent = preview ? orders.latest.slice(0,chartPool) : [];
    const last24h = activity.last24h?.filter(row => UUID.test(row.cup_id) && Number(row.plays) > 0)
      .slice(0,chartPool).map(row => ({id:row.cup_id,plays:Number(row.plays)}));
    const rising = (activity.rising || []).map(({cup_id, recent, previous}) => ({
      id:cup_id, delta:Number(recent) - Number(previous)
    })).filter(row => row.delta > 0 && UUID.test(row.id)).slice(0,chartPool);
    const ids = [...new Set([...slice, ...recent, ...(last24h || []), ...rising].map(row => row.id))];
    const topIds = slice.slice(0, topic ? PAGE_SIZE : preview ? chartPool : POPULAR_SIZE).map(row => row.id);
    // Include both charts in the same cover read. Only popular rows need winner names.
    const coverIds = [...new Set([...topIds, ...(last24h || []).map(row => row.id), ...rising.map(row => row.id)])];
    const [titles, winners] = await Promise.all([
      read('worldcup', 'id,title,title_translations,original_language',
        query => query.in('id', ids).limit(ids.length), deadline),
      page === 1 && sort === 'popular'
        ? leaders(topIds.length + ':' + coverIds.join(','), () => loadLeaders(client, coverIds, new Set(topIds))).catch(() => new Map())
        : new Map()
    ]);
    const byId = new Map(titles.map(row => [row.id, row]));
    const attach = rows => rows.filter(row => byId.has(row.id)).map(row => ({
      ...row, source: byId.get(row.id)
    }));
    const withCovers = rows => attach(rows).map(row => {
      const image = winners.get(row.id)?.image;
      return image ? {...row, image} : row;
    });
    return {total, items:attach(slice).map(row => ({...row, ...winners.get(row.id)})),
      recent:attach(recent), last24h:last24h && withCovers(last24h), rising:withCovers(rising)};
  }

  async function directory(lang, page, {sort = 'popular', preview = false, topic} = {}) {
    if (!Number.isInteger(page) || page < 1 || page > 9999 ||
        (topic !== undefined && (typeof topic !== 'string' || !Object.hasOwn(collections,topic) || preview)) ||
        !['popular', 'latest'].includes(sort) || ((preview || topic) && (page !== 1 || sort !== 'popular'))) {
      throw Error('INVALID_DIRECTORY_VIEW');
    }
    const key = topic ? 'collection:' + topic : preview ? 'preview' : sort + ':' + page;
    const {total, items, recent, last24h, rising} = await pages(key, () => loadPage(page, sort, preview, topic));
    const translate = (rows = []) => rows.filter(row => !preview || showCup(row.source)).map(({source, ...row}) => ({
      ...row, title: worldcupTitle(source, lang)
    })).filter(row => row.title).slice(0, preview ? PREVIEW_SIZE : PAGE_SIZE);
    return {lang, page, preview, sort, total, items:translate(items),
      ...(topic ? {topic} : {}),
      ...(preview ? {recent:translate(recent), rising:translate(rising), ...(last24h && {last24h:translate(last24h)})} : {})};
  }

  directory.random = async () => {
    const {latest} = await snapshot();
    const id = latest[Math.floor(Math.random() * latest.length)]?.id;
    if (!UUID.test(id)) return null;
    // Check visibility again before redirecting from the cached index.
    const rows = await read('worldcup', 'id', query => query.eq('id',id).limit(1), AbortSignal.timeout(1500));
    return rows[0]?.id === id ? id : null;
  };
  return directory;
}

module.exports = {createDirectory, rankCups: (rows, plays) => orderedCups(rows, plays).popular};
