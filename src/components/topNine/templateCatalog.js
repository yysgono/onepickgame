const {uuid} = require('../../utils/topNineSourceMedia.js');
const {savedCategory, templateCategory} = require('./categoryGroups.js');

const PAGE_SIZE = 30;
const CACHE_MS = 60000;
const catalogs = new WeakMap();

async function readPages(queryPage, size, key, signal, rows = new Map()) {
  for (let offset = 0; ; offset += size) {
    if (signal?.aborted) throw signal.reason;
    const query = queryPage(offset);
    const {data, error} = await (query.abortSignal ? query.abortSignal(signal) : query);
    if (error || !Array.isArray(data)) throw error || Error('INVALID_TEMPLATE_LIST');
    const previousSize = rows.size;
    for (const row of data) {
      const id = row[key];
      if (uuid.test(id)) rows.set(id, row);
    }
    if (data.length < size) return rows;
    if (rows.size === previousSize) throw Error('REPEATED_TEMPLATE_PAGE');
  }
}

async function loadCategories(client, signal) {
  const settings = await readPages(offset => client.from('top_nine_template_categories')
    .select('source_worldcup_id,category').order('source_worldcup_id').range(offset, offset + 499),
    500, 'source_worldcup_id', signal);
  const assigned = new Map();
  for (const [id, row] of settings) {
    const category = savedCategory(row.category);
    if (category) assigned.set(id, category);
  }
  return assigned;
}

async function fillSourceCategories(client, rows, signal) {
  // Some versions of the search RPC return only titles and thumbnails.
  const missing = rows.filter(row => !row.template_category && !row.category);
  for (let i = 0; i < missing.length; i += 100) {
    if (signal.aborted) throw signal.reason;
    const batch = missing.slice(i, i + 100);
    const query = client.from('worldcups').select('id,category')
      .is('deleted_at', null).in('id', batch.map(row => row.id));
    const {data, error} = await (query.abortSignal ? query.abortSignal(signal) : query);
    if (error || !Array.isArray(data)) throw error || Error('INVALID_SOURCE_CATEGORIES');
    const byId = new Map(data.map(row => [row.id, row.category]));
    for (const row of batch) row.category = byId.get(row.id);
  }
}

async function buildCatalog(client) {
  // Share public metadata only. Candidate arrays and images stay on the selected cards.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);
  const {signal} = controller;
  try {
    const publicRows = new Map();
    const [presets, categories] = await Promise.allSettled([
      readPages(offset => client.rpc('search_top_nine_sources', {
        p_query: '', p_offset: offset, p_recommended: true
      }), PAGE_SIZE, 'id', signal, publicRows),
      loadCategories(client, signal)
    ]);
    const assigned = categories.value || new Map();
    const rows = [];
    // A failed later page must not discard already available recommendations.
    for (const row of publicRows.values()) {
      if (row.enabled === false || row.deleted_at || row.is_public === false || row.unlisted ||
          (row.visibility && row.visibility !== 'public')) continue;
      rows.push({
        id: row.id, title: row.title, title_translations: row.title_translations,
        original_language: row.original_language, thumbnail: row.thumbnail,
        top_nine_title_translations: row.top_nine_title_translations,
        category: row.category, template_category: assigned.get(row.id)
      });
    }
    let partial = presets.status === 'rejected' || categories.status === 'rejected';
    try {
      await fillSourceCategories(client, rows, signal);
    } catch {
      partial = true;
    }
    return {rows, assigned, partial};
  } finally {
    clearTimeout(timer);
  }
}

function loadCatalog(client) {
  const cached = catalogs.get(client);
  if (cached && cached.expires > Date.now()) return cached.promise;
  // The request has its own deadline so that cancelling one page doesn't cancel another.
  const entry = {expires: Infinity};
  entry.promise = buildCatalog(client).then(result => {
    entry.expires = result.partial ? 0 : Date.now() + CACHE_MS;
    return result;
  }).catch(error => {
    entry.expires = 0;
    throw error;
  });
  catalogs.set(client, entry);
  return entry.promise;
}

function clearCatalog(client) {
  catalogs.delete(client);
}

const nearby = {
  games: ['anime', 'sports'], anime: ['games', 'books', 'movies'],
  books: ['anime', 'movies'], movies: ['anime', 'celebrities', 'books'],
  kpop: ['music', 'celebrities'], celebrities: ['kpop', 'movies', 'music'],
  music: ['kpop', 'celebrities'], sports: ['games', 'celebrities']
};

// Only the paired legacy captions. Do not rename group, performance or custom titles.
function idolAlias(title) {
  const text=String(title||'').replace(/\s+/g,' ').trim();
  if(text==='최애 여자 아이돌 여돌 구절판 만들기')return '여돌';
  if(text==='최애 남자 아이돌 남돌 구절판 만들기')return '남돌';
  return '';
}

function recommendationTitle(title, lang) {
  const alias=lang==='ko' && idolAlias(title);
  return alias?'최애 '+alias+' 구절판 만들기':title;
}

function keywords(row) {
  const title = row.top_nine_title_translations?.ko || row.title_translations?.ko || row.title;
  const generic = /^(?:나의|최애|이상형|월드컵|구절판|취향표|만들기|남자|여자|캐릭터|the|my|top|9)$/i;
  return String(title || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word => word && !generic.test(word));
}

function relatedTemplates(catalog, cup) {
  const {rows, assigned} = catalog;
  if (!rows.length) return [];
  const category = savedCategory(cup.template_category) || assigned.get(cup.id) || templateCategory(cup);
  const neighbors = nearby[category] || [];
  // Start after the current preset in admin order. Every peer gets a turn in
  // the first five links, even in categories with several pages of presets.
  const index = rows.findIndex(row => row.id === cup.id);
  const start = index >= 0 ? index + 1 : parseInt(cup.id.slice(-6), 16) % rows.length;
  const candidates = rows.slice(start).concat(rows.slice(0, start));
  const same = [], close = [], others = [];
  const counts = new Map();
  for (const row of candidates) {
    if (row.id === cup.id) continue;
    const topic = templateCategory(row);
    counts.set(topic, (counts.get(topic) || 0) + 1);
    if (topic === category) same.push(row);
    else if (neighbors.includes(topic)) close.push(row);
    else others.push(row);
  }
  // Promote the closest title match without displacing all neighboring presets.
  const terms = new Set(keywords(cup));
  const match = same.findIndex(row => keywords(row).some(term => terms.has(term)));
  if (match > 0) same.unshift(...same.splice(match, 1));
  // Reorder only eligible recommendations, never inject a hidden or missing preset.
  if (category === 'kpop') {
    const alias = row => idolAlias(row.top_nine_title_translations?.ko || row.title);
    const current = alias(cup);
    if (current) {
      const peer = same.findIndex(row => alias(row) === (current === '남돌' ? '여돌' : '남돌'));
      if (peer > 0) same.unshift(...same.splice(peer, 1));
    }
  }
  // Small topics (sometimes just one preset) have few incoming links of their own.
  const bySize = (a, b) => counts.get(templateCategory(a)) - counts.get(templateCategory(b));
  return same.concat(close.sort(bySize), others.sort(bySize)).slice(0, 12);
}

module.exports = {PAGE_SIZE, loadCategories, loadCatalog, clearCatalog, relatedTemplates, idolAlias, recommendationTitle};
