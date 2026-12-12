const { categoryValues } = require('./categoryGroups.js');
const categoryLabels = require('./categoryLabels.json');
const copy = require('./copy.json');
const { templateTitle } = require('../../utils/contentTitle.js');

const PAGE_SIZE = 30;
const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const topics = {
  games: '게임과 캐릭터', books: '책과 작품 속 인물', anime: '애니와 만화 캐릭터',
  movies: '영화와 드라마', sports: '스포츠 선수와 구단', music: '노래와 아티스트',
  kpop: 'K-pop 그룹과 아이돌', celebrities: '배우와 셀럽', brands: '브랜드와 제품',
  animals_plants: '동물과 식물', other: '다양한 주제'
};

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
  const heading = topic ? topic + ' · ' + words.title : words.title;
  const title = page > 1 ? heading + ' · ' + page : heading;
  let intro = words.subtitle;
  if (topic && lang === 'ko') {
    intro = topics[category] + ' 중에서 내 취향을 가장 잘 보여 주는 아홉 가지를 골라 보세요. 템플릿을 열어 사진을 배치하고 완성한 구절판을 이미지로 저장할 수 있어요.';
  } else if (topic) {
    intro = topic + ' · ' + intro;
  }
  if (page > 1) {
    const examples = templates.slice(0, 2).map(row => templateTitle(row, 'nine', lang)).filter(Boolean);
    intro = [words.templates, ...examples].join(' · ');
  }
  return {title, intro};
}

// Public catalogue only. Share this query between HTML, client navigation and "more".
async function readListing(client, category, page, signal) {
  const start = (page - 1) * PAGE_SIZE;
  const request = query => signal && query.abortSignal ? query.abortSignal(signal) : query;
  const recommended = offset => client.rpc('search_top_nine_sources', {
    p_query: '', p_offset: offset, p_recommended: true
  });
  const query = category === 'all' ? recommended(start) : client.from('top_nine_category_cards')
    .select('id,title,title_translations,top_nine_title_translations')
    .in('category', categoryValues(category))
    .order('sort_order', {ascending: true, nullsFirst: false}).order('id')
    .range(start, start + PAGE_SIZE);
  const {data, error} = await request(query);
  if (error || !Array.isArray(data)) throw error || Error('INVALID_TEMPLATE_LIST');
  const rows = data.slice(0, PAGE_SIZE).filter(row => validId.test(row.id));
  if (!rows.length) return {templates: [], hasNext: false};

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
      original_language: row.original_language, top_nine_title_translations: row.top_nine_title_translations,
      thumbnail: thumbs.get(row.id) || row.thumbnail || ''
    })),
    hasNext: more.status === 'rejected' || more.value,
    partial: more.status === 'rejected' || images.status === 'rejected' || Boolean(images.value?.error)
  };
}

module.exports = {pageNumber, listSlug, listText, readListing};
