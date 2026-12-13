const renderGameGuide = require('./src/seo/renderGameGuide.cjs');
const {localizedBoardTitle, loadBoardTitleSources} = require('./src/components/topNine/localizedTitle.cjs');
const {DEFAULT_LANGUAGE} = require('./src/seo/sitePaths.js');
const {normalizeCategory, categoryValues} = require('./src/components/topNine/categoryGroups.cjs');
const {listSlug, listText, pageNumber, readListing} = require('./src/components/topNine/templateListing.js');
const discoverySeo = require('./content-discovery.cjs');
const categoryLabels = require('./src/components/topNine/categoryLabels.json');
const siteBrand = require('./src/seo/siteBrand.js');
const COPY = require('./src/components/topNine/copy.json');
const searchCopy = require('./src/components/topNine/searchCopy.json');
const {loadSeoTemplate} = require('./seo-template.cjs');
const {preloadHead, preloadBody} = require('./seo-preload.cjs');
const {templatePageTitle} = require('./src/components/topNine/templateIntro.cjs');
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function renderTopNineHtml(template, origin, lang, links = {}) {
  if (!Object.prototype.hasOwnProperty.call(COPY, lang)) return null;
  const {templates = [], boards = [], titleSources = [], category = 'all', recent = [],
    page = 1, hasNext = false} = links;
  const copy = COPY[lang];
  const presets = templates.filter(row => UUID.test(String(row.id)));
  const publicBoards = boards.filter(row => UUID.test(String(row.id))).slice(0, 12);
  const {title: heading, searchTitle, intro, image, frames, frameLabel} = listText(lang, category, page, presets);
  const title = siteBrand.localizeTitle((searchTitle || heading) + ' | One Pick Game', lang);
  const preview = image ? '<meta data-rh="true" property="og:type" content="website">' +
    '<meta data-rh="true" property="og:image" content="' + escape(origin + image) + '">' +
    '<meta data-rh="true" name="twitter:card" content="summary_large_image">' +
    '<meta data-rh="true" name="twitter:image" content="' + escape(origin + image) + '">' : '';
  const downloads = frames ? '<section class="tn-blank-frames"><h2>' + escape(frameLabel) + '</h2>' +
    frames.map(frame => '<a download href="' + escape(frame.src) + '">' + escape(frame.label) + ' PNG</a>').join(' ') +
    '</section>' : '';
  const path = (code, number = page) => escape(origin + '/' + code + '/' + listSlug(category, number));
  const url = path(lang);
  const html = template.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi,'')
    .replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']*)["']|property=["']og:[^"']*["'])[^>]*>/gi,'')
    .replace(/<link\b[^>]*rel=["'](?:canonical|alternate)["'][^>]*>/gi,'')
    .replace(/<html\b[^>]*>/i,'<html lang="' + lang + '" dir="' + (lang === 'ar' ? 'rtl' : 'ltr') + '">')
    .replace(/<div\b[^>]*class=["']loading-screen["'][^>]*>\s*Loading\.\.\.\s*<\/div>/gi,'');
  const alternates = Object.keys(COPY).map(code =>
    '<link data-rh="true" rel="alternate" hreflang="' + code + '" href="' + path(code) + '">').join('');
  const head = '<title data-rh="true">' + escape(title) + '</title>' +
    '<meta data-rh="true" name="description" content="' + escape(intro) + '">' +
    '<meta data-rh="true" name="robots" content="index,follow">' +
    '<link data-rh="true" rel="canonical" href="' + url + '">' + alternates +
    '<link data-rh="true" rel="alternate" hreflang="x-default" href="' + path(DEFAULT_LANGUAGE) + '">' +
    '<meta data-rh="true" property="og:title" content="' + escape(title) + '">' +
    '<meta data-rh="true" property="og:description" content="' + escape(intro) + '">' +
    '<meta data-rh="true" property="og:url" content="' + url + '">' + preview;
  const base = origin + '/' + lang + '/';
  const categories = Object.entries(categoryLabels[lang]).map(([key, label]) =>
    '<a href="' + escape(base + listSlug(key, 1)) + '">' + escape(label) + '</a>').join(' ');
  const list = presets.map(row => '<li><a href="' + escape(base + 'mytop9/templates/' + row.id) +
    '">' + escape(templatePageTitle(row, lang)) + '</a></li>').join('');
  const previous = page > 1 ? '<a rel="prev" href="' + path(lang, page - 1) + '">' + escape(copy.back) + '</a>' : '';
  const next = hasNext ? '<a rel="next" href="' + path(lang, page + 1) + '">' + escape(copy.more) + '</a>' : '';
  const works = publicBoards.map(row => '<li><a href="' + escape(base + 'mytop9/' + row.id) +
    '">' + escape(localizedBoardTitle(row, titleSources, lang)) + '</a></li>').join('');
  const body = '<main style="max-width:1100px;margin:32px auto;padding:24px"><h1>' + escape(heading) +
    '</h1><p>' + escape(intro) + '</p>' + downloads + '<nav>' + categories + '</nav>' +
    (list ? '<section><h2>' + escape(copy.templates) + '</h2><ul>' + list + '</ul><nav>' + previous + ' ' + next + '</nav></section>' : '') +
    (works ? '<section><h2>' + escape(searchCopy[lang].community) + '</h2><ul>' + works + '</ul></section>' : '') +
    '</main>' + discoverySeo.block(recent, lang, 'recent-nine-views') +
    (page === 1 && category === 'all' ? renderGameGuide(lang,'nine') : '');
  // Community boards and thumbnails are optional. Keep usable template links
  // even when one of those independent requests failed.
  const initial = presets.length ? '<script id="top-nine-list-data" type="application/json">' +
    JSON.stringify({templates: presets, category, page, hasNext}).replace(/</g,'\\u003c') + '</script>' : '';
  return html.replace('</head>', () => head + preloadHead() + '</head>')
    .replace('</body>', () => initial + '</body>')
    .replace(/(<div\b[^>]*\bid=["']root["'][^>]*>)/i, root => root + preloadBody(body, lang));
}

async function loadHomeLinks(supabase, category = 'all', page = 1) {
  if (!supabase) return {category, page, templates: [], boards: [], partial: true};
  const signal = AbortSignal.timeout(4000);
  async function readBoards() {
    if (page > 1) return [];
    let query = supabase.from('top_nine_public_boards').select('id,title,source_worldcup_ids,title_is_custom');
    if (category !== 'all') query = query.in('category', categoryValues(category));
    query = query.order('created_at', {ascending:false}).order('id').limit(12);
    const {data, error} = await (query.abortSignal ? query.abortSignal(signal) : query);
    if (error || !Array.isArray(data)) throw Error('BOARD_LIST_UNAVAILABLE');
    return data;
  }
  async function boardLinks() {
    const boards = await readBoards();
    const titleSources = await loadBoardTitleSources(supabase, boards, signal);
    return {boards, titleSources};
  }
  const [listing, community] = await Promise.allSettled([
    readListing(supabase, category, page, signal), boardLinks()
  ]);
  const {boards, titleSources} = community.value || {boards: [], titleSources: []};
  if (listing.status === 'rejected' && !boards.length) throw listing.reason;
  return {category, page, boards, titleSources, templates: [], ...listing.value,
    partial: listing.status === 'rejected' || community.status === 'rejected' || Boolean(listing.value?.partial)};
}

module.exports = function(app, origin, supabase, discovery) {
  // Public, multilingual metadata only. Localize the page after reading the shared rows.
  const cache = discoverySeo.makeCache(Date.now, 8, 60000, rows => !rows.partial && rows.templates.length > 0, 300000);
  app.use(async (req, res, next) => {
    const path = String(req.query?.path || req.path || '').replace(/^\//,'');
    const match = path.match(/^([a-z]{2})\/(mytop9|top-nine)\/?$/);
    if (req.query?.seo !== 'top-nine' && !((!req.query?.seo || req.query?.seo === 'spa') && match)) return next();
    const lang = String(req.query.lang || match?.[1] || DEFAULT_LANGUAGE);
    if (!Object.prototype.hasOwnProperty.call(COPY, lang)) return res.status(404).send('Not found');
    if (match?.[2] === 'top-nine' || req.query?.legacy === '1') {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(req.query || {})) {
        if (['seo','lang','path','legacy'].includes(key)) continue;
        for (const item of Array.isArray(value) ? value : [value]) query.append(key, String(item));
      }
      return res.redirect(301, '/' + lang + '/mytop9' + (query.toString() ? '?' + query : ''));
    }
    if (UUID.test(String(req.query.template || ''))) return res.redirect(301, '/' + lang + '/mytop9/templates/' + req.query.template);
    const category = normalizeCategory(String(req.query.category || 'all'));
    const page = pageNumber(req.query.page);
    if (!page || !Object.prototype.hasOwnProperty.call(categoryLabels.en, category)) return res.status(404).send('Not found');
    try {
      const [shell, links, recent] = await Promise.all([
        loadSeoTemplate(origin), cache(listSlug(category, page), () => loadHomeLinks(supabase, category, page)),
        page === 1 && category === 'all' && discovery ? discoverySeo.optional(discovery.recentTopNine(lang)) : []
      ]);
      if (page > 1 && !links.templates.length) {
        return res.status(links.partial ? 503 : 404).send(links.partial ? 'Please try again' : 'Not found');
      }
      res.setHeader('Cache-Control',links.partial ? 'no-store' : 'public,s-maxage=300,stale-while-revalidate=3600');
      return res.type('html').send(renderTopNineHtml(shell, origin, lang, {...links, recent}));
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).send('Please try again');
    }
  });
};
module.exports.renderTopNineHtml = renderTopNineHtml;
module.exports.loadHomeLinks = loadHomeLinks;
