const {showWork, showCup} = require('./src/seo/homeExposure');
const {legacySource} = require('./src/components/topNine/localizedBoardTitleCore');
const searchTiming = require('./home-search-timing.cjs');
const sitemapIndex = require('./sitemap-index.cjs');
const { selectExamples } = require('./src/seo/resultExamples');
const { RESULT_MAPS, RESULTS_PER_FILE } = sitemapIndex;
const { inlineQuizThumbnail } = require('./src/utils/inlineQuizThumbnail.js');
const { localizedBoardTitle, loadBoardTitleSources } = require('./src/components/topNine/localizedTitle.cjs');
const sharedCards = require('./src/utils/sharedWorldcupCards.js');
const {loadCatalog} = require('./src/components/topNine/templateCatalog.js');
const {candidateMediaFields, publicCandidateMedia} = require('./src/utils/worldcupCandidateMedia.js');
const { boardImage } = require('./src/components/topNine/boardImage.js');
const { originalStorageImageUrl } = require('./src/utils/originalStorageImageUrl.js');
const { imageOf } = require('./src/seo/worldcupMetadata.js');
const tierCardPreview = require('./src/seo/tierCardPreview.js');
const collageLayout = require('./src/components/topNine/collageLayoutCore.js');
const { quizLanguages } = require('./src/seo/quizSeo.cjs');
const { getTierListDetailLanguages } = require('./src/seo/tierDetailSeo.js');
const COPY = require('./src/seo/detailCopy.json');
const LATEST = require('./src/seo/latestGamesCopy.json');
const LATEST_WORLDCUPS = require('./src/seo/recentWorldcupsCopy.json');
const LATEST_TIERS = require('./src/seo/recentTierListsCopy.json');
const RESULT_COPY = require('./src/seo/resultDiscoveryCopy.json');
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const LANGUAGE = new Set(Object.keys(COPY));
const KINDS = {
  worldcup: { table: 'worldcups', path: 'select-round', visibility: true },
  quiz: { table: 'quizzes', path: 'quiz', fields: 'original_language,content_languages,source_worldcup_ids', source: 'source_worldcup_ids' },
  tier: { table: RESULT_MAPS.tier.table, path: 'tier-list', fields: 'original_language,tier_labels,source_worldcup_id', source: 'source_worldcup_id', visibility: true },
  nine: { table: RESULT_MAPS.nine.table, path: 'mytop9', fields: 'source_worldcup_ids', source: 'source_worldcup_ids' },
};
const SITEMAPS = {
  worldcup: { file: 'sitemap-worldcups.xml', seo: 'worldcup-sitemap', fields: 'id,created_at,updated_at' },
  tier: { file: 'sitemap-tier-lists.xml', seo: 'tier-list-sitemap', fields: 'id,created_at,updated_at' },
  nine: { file: 'sitemap-top-nine.xml', seo: 'top-nine-sitemap', fields: 'id,created_at' },
  blog: { file: 'sitemaps/sitemap-blog.xml', seo: 'blog-sitemap', aliases: ['/api/sitemap-blog'], table: 'blog_posts', fields: 'id,language,slug' },
};
// Only read the preview URLs. A full candidate array can be large.
const WORLDCUP_LATEST_FIELDS = 'id,title,title_translations,original_language,first_image:data->0->>image,first_url:data->0->>url,second_image:data->1->>image,second_url:data->1->>url';
const TIER_PREVIEW_FIELDS = 'thumbnail_url,first_image:candidates->0->>image';
const searchCupSlots = [0, 1, 2, 3].map(index => candidateMediaFields.map(field => ({
  key: 'preview_' + index + '_' + field,
  path: 'data->' + index + '->>' + field
})));
const searchCupFields = ['id', ...searchCupSlots.flat().map(({key, path}) => key + ':' + path)].join(',');
const SITEMAP_PAGE_SIZE = 500;
const SITEMAP_URL_LIMIT = 50000;
const SITEMAP_CACHE_HEADERS = 'public, max-age=0, s-maxage=300';
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function map(value) {
  try { return typeof value === 'string' ? JSON.parse(value) || {} : value || {}; }
  catch { return {}; }
}
function label(row, lang) {
  const titles = { ...map(map(row.tier_labels)._titleTranslations), ...map(row.title_translations) };
  return require('./src/utils/contentTitle.js').workTitle(Object.assign({},row,{title_translations:titles}),lang);
}
function sources(kind, row = {}) {
  const list = kind === 'worldcup' ? [row.id] : kind === 'tier' ? [row.source_worldcup_id || map(row.tier_labels)._sourceWorldcupId] : row.source_worldcup_ids;
  return [...new Set((Array.isArray(list) ? list : []).filter(id => UUID.test(String(id))))].slice(0, 3);
}
function link(kind, row, lang) {
  if (kind === 'quiz' && !quizLanguages(row).includes(lang)) return null;
  if (kind === 'tier' && !getTierListDetailLanguages(row).includes(lang)) return null;
  const title = label(row, lang);
  if (!title || !UUID.test(String(row.id))) return null;
  const image = previewImage(row);
  return { href: '/' + lang + '/' + KINDS[kind].path + '/' + row.id, label: title, ...(image ? { image } : {}) };
}
// Exclude mature recommendations from recent activity, including cards whose
// translated label hides the original title. Keep full lists, search and direct URLs intact.
function activityLink(kind, row, lang) {
  const item = link(kind, row, lang);
  if (!item) return null;
  if (kind === 'worldcup') return showCup({...row,label:item.label}) ? item : null;
  const ids = kind === 'tier' ? sources(kind,row) : row.source_worldcup_ids;
  const labels = map(row.tier_labels)._titleTranslations;
  if (labels && !showWork({title_translations:labels})) return null;
  return showWork({...row,label:item.label},Array.isArray(ids)?ids:[]) ? item : null;
}
function previewImage(row) {
  for (const value of [row.thumbnail_url,row.first_image,row.first_url,row.second_image,row.second_url]) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) continue;
    try {
      const url = new URL(value);
      if (url.username || url.password || /\.(mp4|webm|mov|m4v|m3u8|mp3|wav|ogg)$/i.test(url.pathname)) continue;
      const host = url.hostname.replace(/^(?:www\.|m\.)/, '');
      if (['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) {
        const thumbnail = imageOf({ image: url.href });
        if (thumbnail.startsWith('https://i.ytimg.com/')) return thumbnail;
        continue;
      }
      return url.href;
    } catch { /* Try the next candidate URL. */ }
  }
  return '';
}
function searchCover(value) {
  if (typeof value !== 'string' || value.endsWith('/top-nine-empty.png')) return undefined;
  const url = previewImage({thumbnail_url: value});
  return url ? boardImage([{src: originalStorageImageUrl(url)}]) : undefined;
}
const boardVideo = /\.(mp4|webm|mov)(?:[?#]|$)/i;
function boardPreviewSlot(slot) {
  if (!slot || slot.id === 'tn-empty-cell' || typeof slot.src !== 'string') return null;
  const image = previewImage({thumbnail_url:slot.src});
  if (!image && !boardVideo.test(slot.src)) return null;
  try {
    const url = new URL(image || slot.src);
    if (!['https:','http:'].includes(url.protocol) || url.username || url.password ||
        /\/sign\//i.test(url.pathname) || [...url.searchParams.keys()].some(key=>/token|signature|credential|expires|key|auth/i.test(key))) return null;
    return {src:url.href,zoom:Number(slot.zoom)||1,x:Number(slot.x)||0,y:Number(slot.y)||0};
  } catch { return null; }
}
function makeCache(now, capacity = 96, ttl = 120000, cacheable = () => true, staleOnError = 0) {
  const cache = new Map(), pending = new Map();
  return async (key, load) => {
    const entry = cache.get(key);
    if (entry && entry.until > now()) return entry.data;
    if (pending.has(key)) return pending.get(key);
    const work = Promise.resolve().then(load).then(data => {
      if (!cacheable(data)) {
        cache.delete(key);
        return data;
      }
      cache.delete(key);
      cache.set(key, { data, until: now() + ttl });
      while (cache.size > capacity) cache.delete(cache.keys().next().value);
      return data;
    }).catch(error => {
      // Only opt-in public listings may reuse an expired page during an outage.
      // Never extend its deadline or serve a previous list after a successful empty read.
      if (staleOnError && entry && now() < entry.until + staleOnError) return entry.data;
      throw error;
    }).finally(() => pending.delete(key));
    pending.set(key, work);
    return work;
  };
}
function createDiscovery(client, now = Date.now, { absentVisibilityColumns = {} } = {}) {
  const cache = makeCache(now);
  // Detail crawls must not evict shared lists and search catalogues before expiry.
  const latestCache = makeCache(now, 32);
  const searchCache = makeCache(now, 10);
  // Some older installations have neither optional visibility field. Probe
  // absent columns only; auth, timeouts and other errors always fail closed.
  const missing = new Map(Object.entries(absentVisibilityColumns).map(([kind, columns]) => [kind, new Set(columns)]));
  async function readRows(kind, fields, apply, signal) {
    if (!client) throw Error('Public database client unavailable');
    const config = KINDS[kind] || SITEMAPS[kind];
    const absent = missing.get(kind) || new Set();
    const extra = config.visibility ? ['is_public', 'visibility'].filter(name => !absent.has(name)) : [];
    let query = client.from(config.table).select([fields, ...extra].join(','));
    if (kind !== 'nine' && kind !== 'blog') query = query.is('deleted_at', null);
    if (kind === 'quiz') query = query.eq('is_published', true);
    // Exclude non-public rows in the query, before applying the result limit.
    if (extra.includes('is_public')) query = query.or('is_public.is.null,is_public.eq.true');
    if (extra.includes('visibility')) query = query.or('visibility.is.null,visibility.eq.public');
    query = apply(query);
    if (query.abortSignal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) {
      const field = ['42703','PGRST204'].includes(error.code) && extra.find(name => new RegExp('\\b' + name + '\\b').test(error.message || ''));
      if (field) {
        absent.add(field);
        missing.set(kind, absent);
        return readRows(kind, fields, apply, signal);
      }
      throw error;
    }
    if (!Array.isArray(data)) throw Error('Invalid discovery response');
    return data;
  }
  const isPublicRow = row => row && UUID.test(String(row.id)) && row.deleted_at == null &&
    row.is_public !== false && (!row.visibility || row.visibility === 'public') && row.unlisted !== true;
  async function read(kind, fields, apply, signal = AbortSignal.timeout(1800)) {
    return (await readRows(kind, fields, apply, signal)).filter(isPublicRow);
  }
  const fields = (kind, withSources = true) => [
    'id,title', kind === 'nine' ? '' : 'title_translations',
    !withSources && kind === 'quiz' ? 'original_language,content_languages' : KINDS[kind].fields,
    kind === 'tier' ? TIER_PREVIEW_FIELDS :
      kind === 'quiz' ? 'thumbnail_url,category' :
      kind === 'nine' ? 'first_image:slots->0->>src,second_image:slots->1->>src' : '',
  ].filter(Boolean).join(',');
  const newest = (q, size) => q.order('created_at', { ascending: false, nullsFirst: false }).order('id', { ascending: false }).limit(size);
  function latest(kind, lang, category = 'all') {
    const key = ['latest', kind, kind === 'quiz' ? lang : '', category].join(':');
    const select = kind === 'worldcup' ? WORLDCUP_LATEST_FIELDS : fields(kind);
    return latestCache(key, () => read(kind, select, q => {
      if (category !== 'all') q = q.eq('category', category);
      if (kind === 'quiz') q = q.or('content_languages.cs.{'+lang+'},original_language.eq.'+lang);
      return newest(q, 10);
    })).then(rows => rows.map(row => activityLink(kind,row,lang)).filter(Boolean).slice(0,6));
  }
  // Share only public text across locales. Never reuse a translated list
  // in a different language or link to a quiz without playable questions.
  const picks = makeCache(now, 2, 300000);
  async function homePicks(kind, lang) {
    if (!['worldcup','quiz'].includes(kind) || !LANGUAGE.has(lang)) return [];
    const quiz = kind === 'quiz';
    const rows = await picks(kind, () => read(kind,
      'id,title,title_translations,original_language' + (quiz ? ',content_languages,source_worldcup_ids' : ''),
      q => {
        q = q.eq('is_featured', true);
        if (quiz) q = q.gt('question_count', 0);
        return q.order('featured_order', {ascending:true, nullsFirst:false}).order('id').limit(12);
      }, AbortSignal.timeout(1500)));
    const titles = require('./src/utils/contentTitle');
    return rows.flatMap(row => {
      if (quiz) {
        const ids = Array.isArray(row.source_worldcup_ids) ? row.source_worldcup_ids : [];
        if (!quizLanguages(row).includes(lang) || !showWork(row,ids)) return [];
      } else if (!showCup(row)) return [];
      const label = titles.translatedTitle(row,lang);
      return label ? [{href:'/'+lang+'/'+KINDS[kind].path+'/'+row.id, label}] : [];
    });
  }
  async function latestWorldcups(lang, currentId = '') {
    const links = await latest('worldcup', lang);
    return links.filter(item => !item.href.toLowerCase().endsWith('/' + currentId.toLowerCase())).slice(0, 4);
  }
  async function latestTierLists(lang, currentId) {
    const links = await latest('tier', lang);
    return links.filter(item => !item.href.toLowerCase().endsWith('/' + currentId.toLowerCase())).slice(0, 4);
  }
  async function recentTierLists(lang) {
    const rows = await cache('recent-views:tier', () => read('tier', fields('tier'), q =>
      q.not('last_viewed_at','is',null).order('last_viewed_at',{ascending:false}).order('id',{ascending:false}).limit(30)
    ));
    const featured = rows.flatMap(row => {
      const item = activityLink('tier',row,lang);
      return item ? [{ id: row.id, item }] : [];
    }).slice(0,4);
    if (!featured.length) return [];
    const ids = featured.map(row => row.id).sort();
    const previews = await optional(cache('recent-tier-previews:'+ids.join(','), async () => {
      const query = client.from('tier_list_home_cards').select('id,thumbnail_url,tiers,candidates,tier_preview_counts').in('id',ids);
      const {data,error} = await (query.abortSignal ? query.abortSignal(AbortSignal.timeout(1800)) : query);
      if (error) throw error;
      return data || [];
    }));
    const byId = new Map(previews.map(row => [row.id,tierCardPreview.snapshot(row)]));
    return featured.map(({id,item}) => {
      const tierPreview = byId.get(id);
      return tierPreview?.hasTierPreview ? {...item,tierPreview} : item;
    });
  }
  function recentTopNine(lang) {
    return cache('recent-views:nine', async () => {
      if (!client) throw Error('Public database client unavailable');
      const query = client.rpc('get_recent_top_nine_board_ids');
      const {data,error} = await (query.abortSignal ? query.abortSignal(AbortSignal.timeout(1800)) : query);
      if (error) throw error;
      const ids = [...new Set((data || []).map(row=>row.board_id).filter(id=>UUID.test(String(id))))].slice(0,4);
      if (!ids.length) return [];
      const rows = await read('nine','id,title,slots,design,source_worldcup_ids,title_is_custom',q=>q.in('id',ids).limit(ids.length));
      const byId = new Map(rows.map(row=>[row.id,row]));
      const ordered = ids.map(id=>byId.get(id)).filter(Boolean);
      // Cache the source metadata once for the group, never a language-specific
      // title. Only generated titles need a lookup, and custom entries are kept.
      const generated = ordered.filter(row=>Array.isArray(row.source_worldcup_ids) && (row.title_is_custom!==true || legacySource(row)));
      const titleSources = await loadBoardTitleSources(client,generated,AbortSignal.timeout(1800));
      return ordered.map(row=>({...row,titleSources}));
    }).then(rows=>rows.flatMap(row=>{
      const title = localizedBoardTitle(row,row.titleSources,lang);
      if (!showWork(row)) return [];
      const item = activityLink('nine',{...row,title},lang);
      if (!item) return [];
      const slots = Array.from({length:9},(_,index)=>boardPreviewSlot(row.slots?.[index]));
      return [slots.some(Boolean) ? {...item,boardPreview:{slots,design:row.design==='cards'?'cards':'classic'}} : item];
    }));
  }
  async function recentlyPlayedQuizzes(lang, currentId, excluded = []) {
    const ids = await cache('recent-plays:quiz', async () => {
      if (!client) throw Error('Public database client unavailable');
      const query = client.from('quiz_attempts').select('quiz_id').order('created_at',{ascending:false}).limit(80);
      const {data,error} = await (query.abortSignal ? query.abortSignal(AbortSignal.timeout(1800)) : query);
      if (error) throw error;
      return [...new Set((data || []).map(row => row.quiz_id).filter(id => UUID.test(String(id))))];
    });
    const skip = new Set([currentId, ...excluded].map(id => id.toLowerCase()));
    const available = ids.filter(id => !skip.has(id.toLowerCase()));
    if (!available.length) return [];
    const rows = await cache('recent-plays:quiz:' + ids.join(','), () =>
      read('quiz',fields('quiz'),q=>q.in('id',ids).limit(ids.length)));
    const byId = new Map(rows.map(row => [row.id,row]));
    return available.map(id => byId.has(id) ? activityLink('quiz',byId.get(id),lang) : null).filter(Boolean).slice(0,4);
  }
  const jsonSources = new Set();
  async function loadRelated(target, ids) {
    const field = KINDS[target].source;
    if (target === 'worldcup') return read(target,WORLDCUP_LATEST_FIELDS,q=>q.in('id',ids).limit(3));
    if (!field.endsWith('_ids')) return read(target,fields(target),q=>newest(q.in(field,ids),12));
    if (!jsonSources.has(target)) {
      try {
        return await read(target,fields(target),q=>newest(q.overlaps(field,ids),12));
      } catch (error) {
        // The public board view can expose source arrays as JSONB on older deployments.
        // Array overlaps has no JSONB operator; do not broaden the source filter.
        if (error.code !== '42883' || !/jsonb.*&&|&&.*jsonb/i.test(error.message || '')) throw error;
        jsonSources.add(target);
      }
    }
    const result = await Promise.all(ids.map(id =>
      read(target,fields(target),q=>newest(q.contains(field,JSON.stringify([id])),12))));
    return [...new Map(result.flat().map(item=>[item.id,item])).values()];
  }
  async function related(kind, row, lang) {
    const ids = sources(kind, row).sort();
    if (!ids.length) return [];
    const wrapped = await Promise.allSettled(Object.keys(KINDS).filter(key => key !== kind).map(target =>
      cache(['related', target, ...ids].join(':'), () => loadRelated(target,ids)).then(rows =>
        rows.map(r => link(target,r,lang)).filter(Boolean).slice(0,target === 'worldcup' ? 2 : 1))));
    return wrapped.flatMap(item => item.status === 'fulfilled' ? item.value : []).slice(0,4);
  }
  async function worldcupSections(lang, id) {
    // A shared source is a stronger link than a keyword match. One bounded
    // public lookup per source serves both crawlers and in-app navigation.
    const [latest, quizzes] = await Promise.all([
      optional(latestWorldcups(lang,id)),
      optional(cache('source-quiz:'+id, () => read('quiz',
        'id,title,title_translations,content_languages,original_language',
        query => query.contains('source_worldcup_ids',[id]).gt('question_count',0)
          .order('play_count',{ascending:false,nullsFirst:false}).order('created_at',{ascending:false})
          .order('id').limit(4), AbortSignal.timeout(750)))),
    ]);
    const links = quizzes.map(row => link('quiz',row,lang)).filter(Boolean).slice(0,1);
    return { latestWorldcups:latest, links };
  }
  async function quizSections(row,lang) {
    // A category can contain unrelated topics. Keep recents separate and
    // only show public, localized games sharing a source with this quiz.
    const [links, relatedQuizzes, recent] = await Promise.all([
      optional(related('quiz',row,lang)),
      optional(cache('neighbors:'+lang+':'+row.id, async () => {
        const {data,error} = await client.rpc('quiz_neighbors_v1', {p_quiz:row.id,p_lang:lang})
          .abortSignal(AbortSignal.timeout(750));
        if (error || !Array.isArray(data)) throw Error('Quiz recommendations unavailable');
        return data.filter(item=>item && item.id!==row.id && item.title)
          .map(item=>link('quiz',{...item,original_language:lang},lang)).filter(Boolean).slice(0,4);
      })),
      optional(recentlyPlayedQuizzes(lang,row.id))
    ]);
    const seen = new Set([...links,...relatedQuizzes].map(item=>item.href));
    return {links, relatedQuizzes, recentQuizzes:recent.filter(item=>!seen.has(item.href))};
  }
  const current = (kind,id) => cache('current:'+kind+':'+id, () => read(kind, fields(kind), q => q.eq('id',id).limit(1))).then(rows => rows[0]);
  // Share count reads across both root URLs and the old per-game submissions.
  // Only counts, never result URLs, may be reused briefly on DB failure.
  const countCache = makeCache(now, 2, 60000, () => true, 1800000);
  const partCache = makeCache(now, 4, 60000, xml => Boolean(xml));
  const countResults = kind => countCache(kind, () => sitemapIndex.resultCount(client, kind));

  async function resultPart(origin, kind, part) {
    if (typeof part !== 'string' || !/^[1-9][0-9]{0,4}$/.test(part) || Number(part) > sitemapIndex.INDEX_LIMIT) return null;
    const offset = (Number(part) - 1) * RESULTS_PER_FILE;
    return partCache(JSON.stringify([origin,kind,offset]), async () => {
      // A newly created result goes at the end. UUID breaks timestamp ties.
      // Use the same public filters and minimal projection as the unsplit feed.
      const rows = await readRows(kind, SITEMAPS[kind].fields, q => q
        .order('created_at', { ascending: true }).order('id', { ascending: true })
        .range(offset, offset + RESULTS_PER_FILE - 1), AbortSignal.timeout(6000))
        .catch(error => {
          if (error.code === 'PGRST103') return []; // Page beyond the last row.
          throw error;
        });
      const visible = rows.filter(isPublicRow);
      if (!visible.length) return null;
      const xml = sitemapWriter(origin, kind);
      selectExamples(kind, visible).forEach(xml.add);
      return xml.finish();
    });
  }

  // One XML snapshot per kind/origin, shared across concurrent requests in
  // this instance. The CDN serves most repeats without executing a function.
  const sitemapCache = new Map();
  async function buildSitemap(origin, kind) {
    const signal = AbortSignal.timeout(6000);
    const blog = kind === 'blog';
    const xml = blog ? blogSitemapWriter(origin) : sitemapWriter(origin, kind);
    let after = null;
    for (;;) {
      const rows = await readRows(kind, SITEMAPS[kind].fields, q => {
        q = q.order('id', { ascending: true }).limit(SITEMAP_PAGE_SIZE);
        return after === null ? q : q.gt('id', after);
      }, signal);
      if (blog) rows.forEach(xml.add);
      else rows.filter(isPublicRow).forEach(xml.add);
      if (rows.length < SITEMAP_PAGE_SIZE) return xml.finish();
      const next = rows[rows.length - 1]?.id;
      const numericId = blog && /^\d+$/.test(String(next));
      if (!numericId && !UUID.test(String(next))) throw Error('Invalid sitemap page cursor');
      if (after !== null && (numericId ? BigInt(next) <= BigInt(after) : String(next) <= String(after))) throw Error('Invalid sitemap page cursor');
      after = next;
    }
  }
  async function sitemap(origin, kind = 'worldcup', part) {
    if (kind === 'index') {
      const [tier, nine] = await Promise.all([countResults('tier'), countResults('nine')]);
      return sitemapIndex.render(origin, {tier, nine});
    }
    if (!Object.hasOwn(SITEMAPS, kind)) throw Error('Unknown sitemap');
    if (Object.hasOwn(RESULT_MAPS, kind)) {
      if (part !== undefined) return resultPart(origin, kind, part);
      return sitemapIndex.render(origin, { [kind]: await countResults(kind) }, kind);
    }
    const key = JSON.stringify([origin,kind]);
    let entry = sitemapCache.get(key);
    if (!entry) {
      entry = {};
      sitemapCache.set(key, entry);
    }
    if (entry.xml && entry.expires > now()) return entry.xml;
    if (entry.pending) return entry.pending;
    entry.pending = buildSitemap(origin,kind).then(xml => {
      entry.xml = xml;
      entry.expires = now() + 60000;
      return xml;
    }).finally(() => { entry.pending = null; });
    return entry.pending;
  }
  // The catalogue stays text-only. Fetch covers only for this page, in batches
  // shared across locales. Missing or slow thumbnails must not break search.
  const previewCache = makeCache(now, 64, 120000);
  async function searchPreviews(groups) {
    const ids = new Set();
    const duels = new Set();
    const jobs = [];
    const covers = new Map();
    const projection = {
      quiz: 'id,thumbnail_url',
      tier: 'id,' + TIER_PREVIEW_FIELDS + ',second_image:candidates->0->>image_url',
      nine: 'id,thumbnail_url:slots->4->>src,first_image:slots->0->>src,second_image:slots->1->>src'
    };
    const signal = AbortSignal.timeout(1200);
    async function batch(kind, keys, template) {
      const key = [kind, template, ...keys.sort()].join(':');
      const items = await previewCache(key, async () => {
        if (!template) return read(kind, projection[kind], q => q.in('id', keys), signal);
        const table = kind === 'nine' ? 'top_nine_thumbnails' : 'tier_preset_thumbnails';
        const {data, error} = await client.from(table).select('source_worldcup_id,image_url')
          .in('source_worldcup_id', keys).abortSignal(signal);
        if (error) throw error;
        return data.map(item => ({id: item.source_worldcup_id, thumbnail_url: item.image_url}));
      });
      for (const item of items) {
        const cover = (kind === 'quiz' && inlineQuizThumbnail(item.thumbnail_url)) ||
          searchCover(item.thumbnail_url) || searchCover(item.first_image) || searchCover(item.second_image);
        if (cover) covers.set([kind, template, item.id].join(':'), cover);
      }
    }
    for (const {kind, rows} of groups) {
      if (kind === 'random') continue;
      const works = [], templates = [];
      for (const {media} of rows) {
        if (media.sourceId) ids.add(media.sourceId);
        if (kind === 'worldcup') duels.add(media.sourceId);
        if (media.id) works.push(media.id);
        else if (kind !== 'worldcup') templates.push(media.sourceId);
      }
      if (works.length) jobs.push(batch(kind, works, false));
      if (templates.length) jobs.push(batch(kind, templates, true));
    }
    const pairs = new Map();
    async function loadPairs() {
      const cards = await sharedCards.loadCards(client, [...ids], 900);
      for (const card of cards) {
        const images = [...new Set(card.images.map(searchCover).filter(Boolean))];
        if (images.length) pairs.set(card.cup_id, images);
      }
      const missing = [...ids].filter(id => !pairs.has(id) || (duels.has(id) && pairs.get(id).length < 2)).sort();
      if (!missing.length || signal.aborted) return;
      const fallback = await previewCache('cup:' + missing.join(','), () =>
        read('worldcup', searchCupFields, q => q.in('id', missing), signal));
      for (const row of fallback) {
        const images = new Set(pairs.get(row.id));
        for (const slot of searchCupSlots) {
          for (const {key} of slot) {
            if (!row[key]) continue;
            const image = searchCover(publicCandidateMedia(row[key]));
            if (image) {
              images.add(image);
              break;
            }
          }
        }
        pairs.set(row.id, [...images]);
      }
    }
    if (ids.size) jobs.push(loadPairs());
    const settled = await Promise.allSettled(jobs);
    const media = (kind, {id, sourceId, mode}) => {
      if (kind === 'random') return {mode};
      const images = pairs.get(sourceId) || [];
      if (kind === 'worldcup') return {images: images.slice(0, 2), backups: images.length > 2 ? images.slice(2) : undefined};
      return {image: covers.get([kind, !id, id || sourceId].join(':')) || images[0]};
    };
    media.complete = settled.every(job => job.status === 'fulfilled');
    return media;
  }
  function loadPlayCounts(kind, timeout = 1500) {
    return searchCache('home-search:plays:' + kind, async () => {
      const signal = AbortSignal.timeout(timeout);
      if (kind === 'random') {
        const {data, error} = await client.from('random_pick_play_counts').select('mode,play_count').abortSignal(signal);
        if (error) throw error;
        return new Map(data.map(row => [row.mode, row.play_count]));
      }
      const counts = new Map();
      const limit = 1000;
      let after = null;
      for (;;) {
        let query = client.rpc('get_worldcup_play_counts').order('cup_id', {ascending: true}).limit(limit);
        if (after) query = query.gt('cup_id', after);
        const {data, error} = await query.abortSignal(signal);
        if (error) throw error;
        for (const row of data) counts.set(row.cup_id, row.play_count);
        if (data.length < limit) return counts;
        const next = data[data.length - 1].cup_id;
        if (!next || (after && next <= after)) throw Error('INVALID_PLAY_COUNT_CURSOR');
        after = next;
      }
    });
  }
  // Match these settings only against the public World Cup catalogue in searchTitles.
  // Search needs IDs and translated titles, not thumbnails or category assignments.
  async function enabledTemplateTitles(signal) {
    const rows = [];
    const size = 1000;
    let after;
    for (;;) {
      let query = client.from('top_nine_templates').select('source_worldcup_id,title_translations')
        .eq('enabled', true).order('source_worldcup_id', {ascending:true}).limit(size);
      if (after) query = query.gt('source_worldcup_id', after);
      const {data, error} = await query.abortSignal(signal);
      if (error) {
        // Older installations may expose recommendations only through the public RPC.
        if (!['42P01','42703','PGRST204','PGRST205'].includes(error.code)) throw error;
        const catalog = await loadCatalog(client);
        if (catalog.partial) throw Error('TEMPLATE_SEARCH_UNAVAILABLE');
        return catalog.rows;
      }
      for (const row of data) rows.push({id:row.source_worldcup_id, top_nine_title_translations:row.title_translations});
      if (data.length < size) return rows;
      const next = data[data.length-1].source_worldcup_id;
      if (!next || (after && next <= after)) throw Error('INVALID_TEMPLATE_CURSOR');
      after = next;
    }
  }
  const searchCounters = {quiz: 'play_count', tier: 'view_count', nine: 'view_count'};
  // Only use the invoker view where both old visibility fields are known
  // to be absent. Other installations retain their original public filters.
  let compactTier = ['is_public','visibility'].every(field => absentVisibilityColumns.tier?.includes(field));
  const search = require('./home-search.cjs').createSearch(async (kind, select, after, limit, signal, interval) => {
    // 800 keeps both ~3,000-row ranges at four cursor pages while distributing
    // the response size more evenly. Do not increase parallel database reads.
    if (kind === 'tier' && compactTier) limit = Math.min(800, limit);
    const page = query => {
      if (interval?.min) query = query.gte('id', interval.min);
      if (interval?.max) query = query.lt('id', interval.max);
      query = query.order('id', {ascending: true}).limit(limit);
      return after ? query.gt('id', after) : query;
    };
    let rows;
    if (kind === 'tier' && compactTier) {
      const {data, error} = await page(client.from('home_search_tier_titles_v1')
        .select(select + ',view_count')).abortSignal(signal);
      if (error) {
        // Allow a rolling install without this view. A policy or network
        // failure must never trigger an alternative read.
        if (!['42P01','PGRST205'].includes(error.code)) throw error;
        compactTier = false;
      } else {
        if (!Array.isArray(data)) throw Error('Invalid tier title response');
        rows = data;
      }
    }
    if (kind === 'templates') {
      // The category view is a subset of enabled templates. The search joins
      // them to visible World Cups, including presets without a category.
      const enabled = await enabledTemplateTitles(signal);
      return {rows: enabled.filter(isPublicRow), next: null};
    } else if (!rows && searchCounters[kind]) {
      const column = searchCounters[kind];
      try {
        rows = await readRows(kind, select + ',' + column, page, signal);
      } catch (error) {
        if (!['42703','PGRST204'].includes(error.code) || !error.message?.includes(column)) throw error;
        rows = await readRows(kind, select, page, signal);
      }
    } else if (!rows) {
      rows = await readRows(kind, select, page, signal);
    }
    return {
      rows: rows.filter(isPublicRow),
      next: rows.length === limit ? rows[rows.length - 1].id : null
    };
  }, searchCache, searchPreviews, loadPlayCounts, async term => {
    const {data, error} = await client.rpc('home_candidate_matches', {p_term: term})
      .abortSignal(AbortSignal.timeout(1800));
    if (error || !Array.isArray(data)) throw Error('CANDIDATE_SEARCH_UNAVAILABLE');
    return new Set(data.map(row => row.cup_id));
  }, makeCache, now, {splitWorks:true});

  // Keep the title index shared across languages. Never transfer full candidate
  // arrays for category HTML. The browser uses get_worldcup_home_rows for cards.
  async function worldcupCategory(key, page, size) {
    const [titles, plays] = await Promise.all([
      cache('worldcup-category:' + key, async () => {
        const signal = AbortSignal.timeout(4000);
        const rows = [];
        const batch = 500;
        for (let offset = 0; ; offset += batch) {
          const part = await readRows('worldcup', 'id,title,title_translations,original_language', query => {
            const category = key === 'etc'
              ? query.or('category.eq.etc,category.is.null')
              : query.eq('category', key);
            return category.order('created_at', {ascending:false}).order('id', {ascending:false})
              .range(offset, offset + batch - 1);
          }, signal);
          rows.push(...part.filter(isPublicRow));
          if (part.length < batch) return rows;
        }
      }),
      loadPlayCounts('worldcup')
    ]);
    // Stable sort preserves the RPC's created_at and id tie-breakers.
    const sorted = [...titles].sort((a, b) => (plays.get(b.id) || 0) - (plays.get(a.id) || 0));
    const start = (page - 1) * size;
    return {items: sorted.slice(start, start + size), total: sorted.length};
  }
  const directory = require('./worldcup-directory.cjs').createDirectory({
    client, read, loadPlayCounts, makeCache, now
  });
  return {homePicks,latest,latestWorldcups,worldcupCategory,directory,latestTierLists,recentTierLists,recentTopNine,quizSections,worldcupSections,related,current,sitemap,search};
}
function xmlSitemapWriter() {
  const seen = new Set(), items = [];
  return {
    add(url, lastmod = '') {
      if (seen.has(url)) return;
      if (items.length >= SITEMAP_URL_LIMIT) throw Error('Sitemap exceeds 50,000 URLs; split before publishing');
      seen.add(url);
      items.push('<url><loc>' + escape(url) + '</loc>' + lastmod + '</url>');
    },
    finish() {
      return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + items.join('') + '</urlset>';
    },
  };
}
function sitemapWriter(origin, kind) {
  const xml = xmlSitemapWriter();
  function add(row) {
    if (!UUID.test(String(row.id))) return;
    const available = kind === 'tier' ? getTierListDetailLanguages(row) : [];
    const languages = available.length ? available : LANGUAGE;
    const timestamp = [row.updated_at, row.created_at].map(value => Date.parse(value || '')).find(Number.isFinite);
    const lastmod = Number.isFinite(timestamp) ? '<lastmod>' + new Date(timestamp).toISOString() + '</lastmod>' : '';
    for (const lang of languages) xml.add(origin + '/' + lang + '/' + KINDS[kind].path + '/' + row.id, lastmod);
  }
  return {add,finish:xml.finish};
}
function blogSitemapWriter(origin) {
  const xml = xmlSitemapWriter();
  for (const lang of LANGUAGE) xml.add(origin + '/' + lang + '/blog');
  function add(row) {
    // Read through the anonymous public policy. Blog rows in the current
    // publishing flow are live; no title/body or draft editor state is read.
    const { language, slug } = row || {};
    if (!LANGUAGE.has(language) || typeof slug !== 'string' || !slug ||
        slug !== slug.trim() || /^[.]{1,2}$/.test(slug) || /[\\/\u0000-\u001f\u007f]/.test(slug) ||
        slug === 'write') return;
    let encoded;
    try { encoded = encodeURIComponent(slug); } catch { return; }
    // Do not use the fetch time as lastmod. The legacy blog schema does not
    // provide a verified content edit time.
    xml.add(origin + '/' + language + '/blog/' + encoded);
  }
  return {add,finish:xml.finish};
}
function renderWorldcupSitemap(origin, rows) {
  const xml = sitemapWriter(origin,'worldcup');
  rows.forEach(xml.add);
  return xml.finish();
}
function renderBoardPreview(board) {
  const isGrid = board.design === 'cards';
  const cells = board.slots.map((slot,index) => {
    const polygon = collageLayout.layouts[index].style;
    const style = isGrid ? '' : ' style="left:'+polygon.left+';top:'+polygon.top+';width:'+polygon.width+';height:'+polygon.height+';clip-path:'+polygon.clipPath+'"';
    const media = !slot ? '' : boardVideo.test(slot.src)
      ? '<video src="'+escape(slot.src)+'" muted playsinline preload="none"></video>'
      : '<img src="'+escape(slot.src)+'" alt="" loading="lazy" decoding="async">';
    return '<div'+style+'>'+media+'</div>';
  }).join('');
  return '<div class="discovery-board-preview'+(isGrid?' is-grid':'')+'" dir="ltr" aria-hidden="true">'+cells+'</div>';
}
function block(links, language, section) {
  if (!links?.length) return '';
  const result = RESULT_COPY[language] || RESULT_COPY.en;
  const heading = section === 'latest-worldcups' ? LATEST_WORLDCUPS[language] || LATEST_WORLDCUPS.en :
    section === 'latest-tier-lists' ? LATEST_TIERS[language] || LATEST_TIERS.en :
    section === 'recent-tier-views' ? result.recentTier :
    section === 'recent-nine-views' ? result.recentNine :
    section === 'source-quiz' ? result.sameQuiz :
    section === 'related-quizzes' ? result.relatedQuiz :
    section === 'recent-quizzes' ? result.recentQuiz :
    section === 'latest' ? LATEST[language] || LATEST.en : (COPY[language] || COPY.en)[0];
  const cards = ['latest-tier-lists','recent-tier-views','recent-nine-views','related-quizzes','recent-quizzes','quiz-topic'].includes(section);
  const items = links.map(item => {
    const preview = (cards || section === 'latest-worldcups') && item.image
      ? ' data-preview="' + escape(item.image) + '"' : '';
    const tierPreview = section === 'recent-tier-views' && item.tierPreview?.hasTierPreview && item.tierPreview;
    const boardPreview = section === 'recent-nine-views' && item.boardPreview;
    const thumbnail = tierPreview
      ? tierCardPreview.render(tierPreview)
      : boardPreview ? renderBoardPreview(boardPreview)
      : '<img class="discovery-card-image" src="'+escape(item.image || '/default-thumb.png')+'" alt="" loading="lazy" decoding="async">';
    const content = cards
      ? thumbnail+'<span class="discovery-card-title">'+escape(item.label)+'</span>'
      : escape(item.label);
    const snapshot = tierPreview ? ' data-tier-preview="'+escape(JSON.stringify(tierPreview))+'"' :
      boardPreview ? ' data-board-preview="'+escape(JSON.stringify(boardPreview))+'"' : '';
    return '<li><a'+(cards?' class="discovery-card"':'')+' href="' + escape(item.href) + '"' + preview + snapshot + '>' + content + '</a></li>';
  }).join('');
  return '<section class="discovery-links'+(cards?' discovery-card-section':'')+'" data-discovery="'+section+'"><h2>'+escape(heading)+'</h2><ul'+(cards?' class="discovery-card-grid" data-count="'+links.length+'"':'')+'>'+items+'</ul></section>';
}
async function optional(work) {
  try { return await work; } catch { return []; }
}
function install(app, discovery, origin) {
  app.get('/api/home-search', async (req, res) => {
    try {
      await searchTiming.measure(req, () => discovery.search(req, res));
    } catch {
      res.status(503).json({error: 'SEARCH_UNAVAILABLE'});
    }
  });
  async function serve(kind,res,part) {
    try {
      const xml = await discovery.sitemap(origin,kind,part);
      if (xml === null) return res.set('Cache-Control','no-store').status(404).send('Sitemap not found');
      return res.set('Cache-Control',SITEMAP_CACHE_HEADERS).type('application/xml').send(xml);
    } catch {
      // A failed count must not hide the other sitemap families from crawlers.
      if (kind === 'index') {
        const snapshot = require('node:path').join(__dirname, 'public', 'sitemap.xml');
        const xml = await require('node:fs/promises').readFile(snapshot, 'utf8').catch(() => '');
        if (xml) return res.set('Cache-Control','no-store').type('application/xml').send(xml);
      }
      return res.set('Cache-Control','no-store').status(503).type('text/plain').send('Sitemap temporarily unavailable');
    }
  }
  const routeKinds = new Map([['sitemap-index', 'index']]);
  app.get(['/sitemap.xml','/sitemap_index-v2.xml'], (_req,res) => serve('index',res));
  for (const [kind, {stem}] of Object.entries(RESULT_MAPS)) {
    app.get(new RegExp('^/' + stem + '-([0-9]+)[.]xml$'), (req,res) => serve(kind,res,req.params[0]));
  }
  for (const [kind, {file, seo, aliases = []}] of Object.entries(SITEMAPS)) {
    app.get(['/' + file, ...aliases], (_req,res) => serve(kind,res));
    routeKinds.set(seo, kind);
  }
  app.get('/api/content-discovery',async (req,res) => {
    const {kind, lang, id} = req.query;
    if (Object.keys(req.query).some(key => !['kind','lang','id'].includes(key)) ||
        typeof kind !== 'string' || !Object.hasOwn(KINDS,kind) || !LANGUAGE.has(lang) ||
        (id !== undefined && (typeof id !== 'string' || !UUID.test(id))) ||
        (id === undefined && !['quiz','tier','nine'].includes(kind))) {
      return res.set('Cache-Control','no-store').status(400).json({error:'INVALID_DISCOVERY_REQUEST'});
    }
    try {
      let payload;
      if (id === undefined) {
        const links = kind === 'tier' ? await discovery.recentTierLists(lang) :
          kind === 'nine' ? await discovery.recentTopNine(lang) : await discovery.latest(kind,lang);
        payload = { links };
      } else {
        const row = await discovery.current(kind,id);
        if (!row || !link(kind,row,lang)) payload = { links: [] };
        else if (kind === 'worldcup') {
          payload = await discovery.worldcupSections(lang,id);
        } else if (kind === 'tier') payload = { links: await discovery.latestTierLists(lang,id) };
        else if (kind === 'quiz') payload = await discovery.quizSections(row,lang);
        else payload = { links: await discovery.related(kind,row,lang) };
      }
      // IDs can later become private. Keep response caching short and public-only.
      return res.set('Cache-Control','public, max-age=0, s-maxage=60').json(payload);
    } catch {
      return res.set('Cache-Control','no-store').status(503).json({error:'DISCOVERY_UNAVAILABLE'});
    }
  });
  app.use((req,res,next) => {
    const kind = routeKinds.get(req.query?.seo);
    if (!kind || !['GET','HEAD'].includes(req.method)) return next();
    return serve(kind,res,req.query.part);
  });
}
module.exports = { createDiscovery, renderWorldcupSitemap, block, optional, install, makeCache };
