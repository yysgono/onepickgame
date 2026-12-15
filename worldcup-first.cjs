'use strict';

const { loadCards } = require('./src/utils/sharedWorldcupCards');
const keys = ['korea', 'anime_manga', 'game'];

// Only project public card fields. A card without a snapshot still needs the
// candidate images for the existing live winner ranking fallback.
function card(cup, images) {
  const { id, title, title_translations, original_language, category, owner, creator,
    creator_id, created_at, updated_at, modified_at, play_count } = cup;
  if (!id || !Array.isArray(cup.data) || [owner, creator, creator_id].some(v => String(v).includes('@'))) {
    throw Error('Use original card response');
  }
  const item = { id, title, title_translations, original_language, category, owner, creator,
    creator_id, created_at, updated_at, modified_at, play_count };
  if (images?.length && play_count != null) item._homeImages = images;
  item.data = cup.data.map(({ id, name, title, name_translations, image }) => {
    const candidate = { id, name, title, name_translations };
    if (!item._homeImages) candidate.image = image;
    return candidate;
  });
  if (!item.data.some(c => String(c.name || c.title || '').trim())) {
    item.description = cup.description;
    item.description_translations = cup.description_translations;
    item.desc = cup.desc;
  }
  return item;
}

async function readFirstPage(client, size) {
  const query = client.rpc('get_worldcup_home_rows', {
    p_requests: keys.map(key => ({ key, offset: 0, limit: size, sort: 'popular' })),
    p_search: '', p_creator: '', p_include_activity: true,
  });
  const { data, error } = await query.abortSignal(AbortSignal.timeout(3500));
  if (error || !data?.totals || !Array.isArray(data.activity?.created)) throw Error('Home unavailable');
  const ids = keys.flatMap(key => data.rows[key].items.map(cup => cup.id));
  const snapshots = await loadCards(client, ids, 750);
  const previews = new Map(snapshots.map(row => [String(row.cup_id), row.images]));
  const rows = {};
  for (const key of keys) {
    const { offset, total, items } = data.rows[key];
    rows[key] = { offset, total, items: items.map(cup => card(cup, previews.get(String(cup.id)))) };
  }
  // Recent plays are read separately by Home, using the current activity rules.
  const created = data.activity.created.map(({ cup, time }) => ({
    cup: { id: cup.id, title: cup.title, title_translations: cup.title_translations }, time,
  }));
  return { rows, totals: data.totals, activity: { created, played: [] } };
}

function install(app, publicClient) {
  // At most six distinct requests. Never accept user filters or credentials.
  const pending = new Map();
  app.get('/api/worldcup-first/:size', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!/^[1-6]$/.test(req.params.size)) return res.sendStatus(400);
    if (!publicClient) return res.sendStatus(503);
    const size = Number(req.params.size);
    try {
      if (!pending.has(size)) {
        pending.set(size, readFirstPage(publicClient, size).finally(() => pending.delete(size)));
      }
      const page = await pending.get(size);
      return res.set('Cache-Control', 'public, max-age=0, s-maxage=8').json(page);
    } catch {
      return res.sendStatus(503);
    }
  });
}

// Start the one matching request during HTML parsing, before the blocking
// translation script. Match Home's card widths, gaps and horizontal padding.
function preloadLinks() {
  const mobileEnd = 599;
  const mobileOne = 84 + 360 + 7;
  const ranges = [[1, 0, mobileOne], [2, mobileOne + 1, mobileEnd]];
  let start = mobileEnd + 1;
  for (let size = 1; size <= 6; size++) {
    const end = 152 + size * (504 + 13);
    ranges.push([size, start, end]);
    start = end + 1;
  }
  return ranges.map(([size, min, max]) =>
    '<link rel="preload" as="fetch" crossorigin="anonymous" href="/api/worldcup-first/' + size +
    '" media="(min-width:' + min + 'px) and (max-width:' + max + 'px)">'
  ).join('');
}

module.exports = { install, preloadLinks };
