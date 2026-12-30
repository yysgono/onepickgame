const {gameTitleRank} = require('../../utils/gameTitleRank');
const { categoryValues, templateCategory } = require('./categoryGroups.js');
const categoryLabels = require('./categoryLabels.json');
const copy = require('./copy.json');
const { templateTitle, translationMap } = require('../../utils/contentTitle.js');
const { PAGE_SIZE, loadCatalog } = require('./templateCatalog.js');
const { uuid: validId } = require('../../utils/topNineSourceMedia.js');

const {categories, layout} = require('./nineDiscovery');

function pageNumber(value) {
  if (value == null) return 1;
  return typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 0;
}

function listSlug(category, page) {
  const params = new URLSearchParams();
  if (category !== 'all') params.set('category', category);
  if (page > 1) params.set('page', String(page));
  return 'mytop9' + (params.toString() ? '?' + params : '');
}

function listText(lang, category, page, templates) {
  const words = copy[lang];
  const topic = category === 'all' ? '' : categoryLabels[lang][category];
  const heading = !topic ? words.title : lang === 'ko'
    ? topic + ' 구절판 템플릿' : topic + ' · ' + words.title;
  const title = page > 1 ? heading + ' · ' + page : heading;
  let intro = words.subtitle;
  if (topic && page === 1) {
    const examples = [...new Set(templates.slice(0, 2).map(row => templateTitle(row, 'nine', lang)).filter(Boolean))];
    const lead = lang === 'ko' ? categories[category][1] : topic + ' · ' + layout[lang];
    intro = [lead, ...examples.filter(name => name.length <= 50 && !lead.includes(name))].join(' · ');
  }
  if (page > 1) {
    const examples = templates.slice(0, 2).map(row => templateTitle(row, 'nine', lang)).filter(Boolean);
    intro = [words.templates, ...examples].join(' · ');
  }
  if (category === 'all' && page === 1) {
    // The international landing page uses a CSS illustration, not a hero photo.
    if (lang !== 'ko') return {title, intro, shareImage: '/onepick-social.png'};
    return {
      title, intro,
      searchTitle: '최애 이상형 구절판 만들기 – 나만의 취향표',
      image: '/ui/top9-example-v2.jpg',
      frameLabel: '구절판 빈 틀 다운로드',
      frames: [
        {label: '기본형', src: '/ui/mytop9-classic.png'},
        {label: '카드형', src: '/ui/mytop9-cards.png'}
      ]
    };
  }
  if(lang==='ko' && topic){
    const localized=categories[category][0]+(page>1?' · '+page:'');
    return {title:localized,searchTitle:localized,intro};
  }
  return {title, intro};
}

async function categoryRows(client, category, start, keyword, signal) {
  if (keyword && typeof client.rpc === 'function') {
    // Filter and rank before the 30-card window. The extra row is the next-page probe.
    const query = client.rpc('opg_nine_ranked_sources', {
      p_query: keyword, p_offset: start, p_recommended: true, p_category: categoryValues(category)[0]
    });
    const result = await (signal && query.abortSignal ? query.abortSignal(signal) : query);
    if (signal?.aborted) throw signal.reason;
    if (Array.isArray(result.data) && !result.error) return result;
    // Keep the catalogue fallback for a rolling deployment with an older schema.
    if (!['PGRST202', '42883'].includes(result.error?.code)) {
      throw result.error || Error('INVALID_TEMPLATE_SEARCH');
    }
  }
  const catalog = await loadCatalog(client);
  if (signal?.aborted) throw signal.reason;
  const ranks = new Map();
  function rank(row) {
    if (!ranks.has(row.id)) {
      const titles = [row.title, ...Object.values(translationMap(row.title_translations)),
        ...Object.values(translationMap(row.top_nine_title_translations))];
      ranks.set(row.id, Math.max(0, ...titles.map(title => gameTitleRank(title, keyword))));
    }
    return ranks.get(row.id);
  }
  const matches = row => rank(row) > 0;
  const ranked = rows => keyword ? rows.sort((a,b) => rank(b)-rank(a)) : rows;
  const presets = catalog.partial ? [] : catalog.rows.filter(row => templateCategory(row) === category);
  const presetIds = new Set(presets.map(row => row.id));
  const hasLegacyCards = [...catalog.assigned].some(([id, topic]) => topic === category && !presetIds.has(id));
  // The public RPC already has the titles and the administrator's display order.
  // Reuse them across category links, localized searches and subsequent pages.
  if (presets.length && !hasLegacyCards) {
    const filtered = keyword ? presets.filter(matches) : presets;
    return {data: ranked(filtered).slice(start, start + PAGE_SIZE + 1)};
  }
  const automatic = presets.filter(row => !row.template_category && (!keyword || matches(row)));

  // Keep manually grouped cards (including older non-featured ones) in their
  // original order. Append inferred presets before slicing the combined page.
  const rows = [];
  const first = automatic.length ? 0 : start;
  for (let offset = first; offset <= start + PAGE_SIZE; offset += 500) {
    if (signal?.aborted) throw signal.reason;
    const last = Math.min(start + PAGE_SIZE, offset + 499);
    const source = keyword
      ? client.rpc('title_ranked_nine_category_cards', {p_term:keyword}, {get:true})
      : client.from('top_nine_category_cards');
    let query = source.select('id,title,title_translations,top_nine_title_translations,category,sort_order')
      .in('category', categoryValues(category));
    if (!keyword) query = query.order('sort_order', {ascending:true, nullsFirst:false}).order('id');
    query = query.range(offset,last);
    const {data, error} = await (signal && query.abortSignal ? query.abortSignal(signal) : query);
    if (error || !Array.isArray(data)) throw error || Error('INVALID_TEMPLATE_LIST');
    rows.push(...data);
    if (data.length < last - offset + 1) break;
  }
  const seen = new Set(rows.map(row => row.id));
  const combined = rows.concat(automatic.filter(row => !seen.has(row.id)));
  return {data: ranked(combined).slice(start - first, start - first + PAGE_SIZE + 1), partial: catalog.partial};
}

// Public catalogue only. Share this query between HTML, client navigation and "more".
function readListing(client, category, page, signal) {
  return readTemplateRows(client, category, (page - 1) * PAGE_SIZE, signal);
}

async function readTemplateRows(client, category, start, signal, keyword = '') {
  const request = query => signal && query.abortSignal ? query.abortSignal(signal) : query;
  const recommended = offset => client.rpc('search_top_nine_sources', {
    p_query: '', p_offset: offset, p_recommended: true
  });
  const {data, error, partial} = category === 'all' ? await request(recommended(start))
    : await categoryRows(client, category, start, keyword, signal);
  if (error || !Array.isArray(data)) throw error || Error('INVALID_TEMPLATE_LIST');
  const rows = data.slice(0, PAGE_SIZE).filter(row => validId.test(row.id));
  if (!rows.length) return {templates: [], hasNext: false, partial: Boolean(partial)};

  async function hasNextPage() {
    if (category !== 'all' || data.length !== PAGE_SIZE) return data.length > PAGE_SIZE;
    // The RPC returns at most 30 entries. Don't point crawlers to an empty last page.
    const next = await request(recommended(start + PAGE_SIZE).limit(1));
    if (next.error || !Array.isArray(next.data)) throw next.error || Error('INVALID_TEMPLATE_LIST');
    return next.data.some(row => validId.test(row.id) && !rows.some(current => current.id === row.id));
  }
  const [more, images] = await Promise.allSettled([
    hasNextPage(),
    request(client.from('top_nine_thumbnails').select('source_worldcup_id,image_url')
      .in('source_worldcup_id', rows.map(row => row.id)))
  ]);
  const thumbs = new Map((images.value?.data || []).map(row => [row.source_worldcup_id, row.image_url]));
  return {
    templates: rows.map(row => ({
      id: row.id, title: row.title, title_translations: row.title_translations,
      category: category === 'all' ? row.category : category, sort_order: row.sort_order,
      original_language: row.original_language, top_nine_title_translations: row.top_nine_title_translations,
      thumbnail: thumbs.get(row.id) || row.thumbnail || ''
    })),
    hasNext: more.status === 'rejected' || more.value,
    partial: Boolean(partial) || more.status === 'rejected' || images.status === 'rejected' || Boolean(images.value?.error)
  };
}

module.exports = {pageNumber, listSlug, listText, readListing, readTemplateRows};
