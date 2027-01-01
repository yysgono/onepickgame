const {isTopNineTemplateExcluded} = require('./src/utils/topNineSourceMedia.js');
const { DEFAULT_LANGUAGE } = require('./src/seo/sitePaths.js');
const siteBrand = require('./src/seo/siteBrand.js');
const { boardDescription, boardSearchTitle } = require('./src/components/topNine/boardDescription.cjs');
const { localizedBoardTitle } = require('./src/components/topNine/localizedTitle.cjs');
const { boardSources: readBoardSources } = require('./public-detail-data.cjs');
const COPY = require('./src/components/topNine/copy.json');
const { loadSeoTemplate } = require('./seo-template.cjs');
const { preloadHead, preloadBody } = require('./seo-preload.cjs');
const { makeCache } = require('./content-discovery.cjs');
const htmlCache = require('./public-html-cache.cjs');

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const root = /(<div\b[^>]*\bid\s*=\s*(?:["']root["']|root(?=[\s>]))[^>]*>)(?:\s*<div\s+class=(?:["']loading-screen["']|loading-screen)\s*>\s*Loading\.\.\.\s*<\/div>)?/i;
const boardPath = (lang, id) => '/' + lang + '/mytop9/' + id;

const { renderExample } = require('./result-examples.cjs');
const { boardImage } = require('./src/components/topNine/boardImage.js');
const { templateTitle } = require('./src/utils/contentTitle.js');

function templateLinks(board, lang) {
  if (board.unlisted) return '';
  const ids = new Set(board.source_worldcup_ids || board.sourceIds || []);
  const links = (board.titleSources || []).filter(source => uuid.test(source.id) && ids.has(source.id) && !isTopNineTemplateExcluded(source.id));
  return links.map(source => {
    const name = templateTitle(source, 'nine', lang);
    const label = COPY[lang].reuseTemplate + (name ? ' — ' + name : '');
    return '<a href="/' + lang + '/mytop9/templates/' + source.id + '">' + escape(label) + '</a>';
  }).join(' ');
}

function renderBoardHtml(template, origin, lang, board) {
  const displayTitle = localizedBoardTitle(board, board.titleSources, lang);
  const title = siteBrand.localizeTitle(boardSearchTitle(displayTitle, board, lang) + ' | One Pick Game', lang);
  const description = boardDescription(board, lang);
  const url = origin + boardPath(lang, board.id);
  const slots = (Array.isArray(board.slots) ? board.slots : []).filter(candidate => candidate && candidate.id !== 'tn-empty-cell');
  const image = boardImage(slots);
  const html = template.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*\s(?:name|property)\s*=\s*(?:["'](?:description|robots|og:[^"']*|twitter:[^"']*)["']|(?:description|robots|og:[^\s>]+|twitter:[^\s>]+)(?=[\s/>]))[^>]*>/gi, '')
    .replace(/<link\b[^>]*\srel\s*=\s*(?:["'](?:canonical|alternate)["']|(?:canonical|alternate)(?=[\s/>]))[^>]*>/gi, '')
    .replace(/<html\b[^>]*>/i, '<html lang="' + lang + '" dir="' + (lang === 'ar' ? 'rtl' : 'ltr') + '">');
  if (!root.test(html) || !/<\/head>/i.test(html)) throw Error('Invalid board HTML shell');

  const meta = (attribute, name, value) => '<meta data-rh="true" ' + attribute + '="' + name + '" content="' + escape(value) + '">';
  const alternateLink = (code, language = code) => '<link data-rh="true" rel="alternate" hreflang="' +
    code + '" href="' + escape(origin + boardPath(language, board.id)) + '">';
  const head = [
    '<title data-rh="true">' + escape(title) + '</title>',
    meta('name', 'description', description),
    meta('name', 'robots', board.unlisted ? 'noindex,follow' : 'index,follow'),
    '<link data-rh="true" rel="canonical" href="' + escape(url) + '">',
    ...(!board.unlisted ? [...Object.keys(COPY).map(code => alternateLink(code)), alternateLink('x-default', DEFAULT_LANGUAGE)] : []),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:type', 'article'),
    ...(image ? [meta('property', 'og:image', image)] : []),
  ].join('');
  const selection = renderExample('nine', board, lang, escape) ||
    '<ul>' + slots.map(candidate => '<li>' + escape(candidate.name) + '</li>').join('') + '</ul>';
  const content = '<article><h1>' + escape(displayTitle) + '</h1><p>' + escape(description).replace(/\n/g, '<br>') +
    '</p>' + selection + templateLinks(board, lang) + ' <a href="' + origin + '/' + lang + '/mytop9">' + escape(COPY[lang].title) + '</a></article>';
  const bootstrap = board.unlisted ? '' : '<script id="top-nine-board-data" type="application/json">' +
    JSON.stringify({ lang, board }).replace(/</g, '\\u003c') + '</script>';
  return html.replace(/<\/head>/i, () => head + bootstrap + preloadHead() + '</head>')
    .replace(root, (_, opening) => opening + preloadBody(content, lang));
}

module.exports = function (app, supabase, origin, publicClient = supabase, cacheEnabled = false) {
  // A template's public titles cover every locale. Always recheck the board itself.
  const readPublicBoard = require('./public-page-guard.cjs').concurrentDetailRead();
  const sourceTitles = makeCache(Date.now, 64, 60000, rows => rows.length > 0);
  function boardSources(board, fresh) {
    const ids = board.source_worldcup_ids;
    if (board.unlisted || !Array.isArray(ids) || !ids.length) return [];
    // After a tag purge, a previously saved title must not refill the CDN.
    if (fresh) return readBoardSources(publicClient, board);
    return sourceTitles(JSON.stringify(ids), () => readBoardSources(publicClient, board));
  }

  app.use(async (req, res, next) => {
    const path = String(req.query?.path || req.path || '').replace(/^\//, '');
    const match = path.match(/^([a-z]{2})\/mytop9\/([^/]+)\/?$/);
    if (req.query?.seo !== 'top-nine-board' && !((!req.query?.seo || req.query?.seo === 'spa') && match)) return next();
    const lang = String(match?.[1] || req.query?.lang || DEFAULT_LANGUAGE);
    const id = String(match?.[2] || req.query?.id || '');
    res.setHeader('Cache-Control', 'no-store');
    if (!Object.hasOwn(COPY, lang) || !uuid.test(id)) return res.status(404).send('Not found');
    try {
      const { data: publicData, error } = await readPublicBoard(req, id, () => publicClient.from('top_nine_public_boards')
        .select('id,title,slots,show_names,show_ranks,author_id,source_worldcup_ids,guest_nickname,category,title_is_custom,design')
        .eq('id', id).maybeSingle());
      if (error) throw error;
      let board = publicData;
      if (!board) {
        const link = await supabase.rpc('get_top_nine_link', { p_id: id });
        if (link.error) throw link.error;
        if (link.data) board = { id, title: link.data.title, slots: link.data.slots, show_names: link.data.names, unlisted: true };
      }
      if (!board) return res.status(404).send('Not found');
      if (board.unlisted) res.setHeader('X-Robots-Tag', 'noindex,follow');
      const share = cacheEnabled && !!publicData && !board.unlisted &&
        board.id === id.toLowerCase() && htmlCache.anonymous(req);
      const [shell, titleSources] = await Promise.all([loadSeoTemplate(origin), boardSources(board, share)]);
      const html = renderBoardHtml(shell, origin, lang, { ...board, titleSources });
      if (share && !titleSources.partial) htmlCache.board(res, board, titleSources);
      return res.type('html').send(html);
    } catch { return res.status(503).send('Please try again'); }
  });
};
module.exports.renderBoardHtml = renderBoardHtml;
