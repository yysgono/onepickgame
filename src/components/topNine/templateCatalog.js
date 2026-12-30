const {uuid, firstImage} = require('../../utils/topNineSourceMedia.js');
const {savedCategory, templateCategory} = require('./categoryGroups.js');

const PAGE_SIZE = 30;
const CATALOG_BATCH = 500;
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

// Only the two public directory readers share this map. The administrator
// always calls loadCategories directly, including immediately after an edit.
const categoryReads = new WeakMap();
async function publicCategories(client, signal) {
  let entry = categoryReads.get(client);
  if (!entry || entry.expires <= Date.now()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    entry = {expires: Infinity};
    entry.promise = loadCategories(client, controller.signal).then(assigned => {
      entry.expires = assigned.size ? Date.now() + CACHE_MS : 0;
      return assigned;
    }).catch(error => {
      entry.expires = 0;
      throw error;
    }).finally(() => clearTimeout(timer));
    categoryReads.set(client, entry);
  }
  // Timing out a related link must not cancel a concurrent full directory.
  let cancel;
  const aborted = new Promise((_, reject) => {
    cancel = () => reject(signal.reason);
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, {once: true});
  });
  try {
    return new Map(await Promise.race([entry.promise, aborted]));
  } finally {
    signal.removeEventListener('abort', cancel);
  }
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

// The interactive search RPC is capped at 30. The directory needs all enabled
// titles for its category, popularity and related links, but no candidate arrays.
async function loadRecommendations(client, signal, rows, indexOnly) {
  const presets = new Map();
  // The related-card ranking only looks at Korean keywords and the base title.
  // Fetch complete translations after selecting the visible IDs.
  const fields = indexOnly
    ? 'source_worldcup_id,enabled,sort_order,ko:title_translations->ko,' +
      'cup:worldcups!inner(id,title,ko:title_translations->ko,category,created_at)'
    : 'source_worldcup_id,enabled,sort_order,title_translations,' +
    'cup:worldcups!inner(id,title,title_translations,original_language,category,created_at,tier_preset_thumbnail_url)';
  try {
    await readPages(offset => client.from('top_nine_templates').select(fields)
      .eq('enabled', true).is('cup.deleted_at', null)
      .order('sort_order', {ascending: true, nullsFirst: false}).order('source_worldcup_id')
      .range(offset, offset + CATALOG_BATCH - 1), CATALOG_BATCH, 'source_worldcup_id', signal, presets);
  } catch (error) {
    if (indexOnly) throw error;
    // Older installations without an exposed relationship keep the original RPC.
    // Do not restart a large read after a timeout or discard a usable first batch.
    if (!presets.size) {
      if (signal.aborted) throw error;
      return readPages(offset => client.rpc('search_top_nine_sources', {
        p_query: '', p_offset: offset, p_recommended: true
      }), PAGE_SIZE, 'id', signal, rows);
    }
    for (const preset of presets.values()) addPreset(preset);
    throw error;
  }

  function addPreset(preset) {
    const cup = preset.cup;
    if (!preset.enabled || cup?.id !== preset.source_worldcup_id || cup.deleted_at ||
        cup.is_public === false || cup.unlisted || (cup.visibility && cup.visibility !== 'public')) return;
    if (indexOnly && (!Object.hasOwn(preset, 'ko') || !Object.hasOwn(cup, 'ko'))) {
      throw Error('Missing template keyword columns');
    }
    rows.set(cup.id, indexOnly ? {
      id: cup.id, title: cup.title, category: cup.category,
      title_translations: {ko: cup.ko}, top_nine_title_translations: {ko: preset.ko}
    } : {
      id: cup.id, title: cup.title, title_translations: cup.title_translations,
      original_language: cup.original_language, category: cup.category, thumbnail: cup.tier_preset_thumbnail_url,
      top_nine_title_translations: preset.title_translations
    });
  }
  // Keep the RPC's tie breakers even when equal sort values cross a batch boundary.
  const ordered = [...presets.values()].sort((a,b) => {
    const rank = (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity);
    if (rank) return rank;
    const left = a.cup?.created_at ?? '~', right = b.cup?.created_at ?? '~';
    return left === right ? a.source_worldcup_id.localeCompare(b.source_worldcup_id) : left > right ? -1 : 1;
  });
  for (const preset of ordered) addPreset(preset);
  if (indexOnly) return;

  // Look up the first image only for cups without a stored thumbnail.
  const missing = [...rows.values()].filter(row => !row.thumbnail).map(row => row.id);
  for (let i = 0; i < missing.length; i += 100) {
    if (signal.aborted) throw signal.reason;
    const batch = missing.slice(i, i + 100);
    const query = client.from('worldcups').select('id,' + firstImage)
      .is('deleted_at', null).in('id', batch);
    const {data,error} = await (query.abortSignal ? query.abortSignal(signal) : query);
    if (error || !Array.isArray(data)) throw error || Error('INVALID_SOURCE_IMAGES');
    for (const row of data) if (batch.includes(row.id)) rows.get(row.id).thumbnail = row.image;
  }
}

async function buildCatalog(client, timeoutMs, indexOnly = false) {
  // Share public metadata only. Candidate arrays and images stay on the selected cards.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const {signal} = controller;
  try {
    const publicRows = new Map();
    const [presets, categories] = await Promise.allSettled([
      loadRecommendations(client, signal, publicRows, indexOnly),
      publicCategories(client, signal)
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
    if (indexOnly && partial) throw Error('Incomplete template index');
    return {rows, assigned, partial};
  } finally {
    clearTimeout(timer);
  }
}

function readTemplateIndex(client) {
  return buildCatalog(client, 2800, true);
}

function loadCatalog(client, timeoutMs = 2800) {
  const cached = catalogs.get(client);
  if (cached && cached.expires > Date.now()) return cached.promise;
  // The request has its own deadline so that cancelling one page doesn't cancel another.
  const entry = {expires: Infinity};
  entry.promise = buildCatalog(client, timeoutMs).then(result => {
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
  categoryReads.delete(client);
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

module.exports = {PAGE_SIZE, loadCategories, loadCatalog, readTemplateIndex, clearCatalog, relatedTemplates, idolAlias, recommendationTitle};
