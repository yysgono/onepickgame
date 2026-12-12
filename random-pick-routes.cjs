const renderGameGuide = require('./src/seo/renderGameGuide.cjs');
const {DEFAULT_LANGUAGE} = require('./src/seo/sitePaths.js');
const siteBrand = require('./src/seo/siteBrand.js');
const topicIntros = require('./src/components/randomPick/topicIntros.json');
const pages = require('./src/components/randomPick/recommendationPages.json');
const labels = require('./src/components/randomPick/homeRecommendationLabels.json');
const copyByLang = require('./src/components/randomPick/randomPickCopy.json');
const {loadSeoTemplate} = require('./seo-template.cjs');
const {preloadHead, preloadBody} = require('./seo-preload.cjs');

const modes = Object.keys(copyByLang.ko.modes);
const languages = Object.keys(copyByLang);
const topics = Object.keys(pages);
const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));

function validPage(lang, mode) {
  return languages.includes(lang) && (!mode || modes.includes(mode) || topics.includes(mode));
}

function renderRandomHtml(template, origin, lang, mode = '') {
  if (!validPage(lang, mode)) return null;
  const copy = copyByLang[lang];
  const topic = pages[mode];
  const titleLabel = topic ? labels[lang][topic.index] : copy.modes[mode];
  const title = siteBrand.localizeTitle(mode ? titleLabel + ' | OnePickGame' : copy.seoTitle, lang);
  const description = topic ? topicIntros[lang][mode] : mode ? copy.modeDescriptions[mode] : copy.intro;
  const heading = !mode ? copy.heading : topic ? titleLabel : titleLabel + ' · ' + copy.heading;
  const path = '/random-pick' + (mode ? '/' + mode : '');
  const url = origin + '/' + lang + path;
  const alternate = (code, target = code) => '<link data-rh="true" rel="alternate" hreflang="' + code +
    '" href="' + origin + '/' + target + path + '">';
  const head = [
    '<title data-rh="true">' + escape(title) + '</title>',
    '<meta data-rh="true" name="description" content="' + escape(description) + '">',
    '<meta data-rh="true" name="robots" content="index,follow">',
    '<link data-rh="true" rel="canonical" href="' + url + '">',
    ...languages.map(code => alternate(code)),
    alternate('x-default', DEFAULT_LANGUAGE),
    '<meta data-rh="true" property="og:title" content="' + escape(title) + '">',
    '<meta data-rh="true" property="og:description" content="' + escape(description) + '">',
    '<meta data-rh="true" property="og:url" content="' + url + '">',
    '<meta data-rh="true" property="og:type" content="website">',
    '<meta data-rh="true" property="og:image" content="' + origin + '/ogimg.png">',
    '<meta data-rh="true" name="twitter:card" content="summary_large_image">'
  ].join('');

  const base = origin + '/' + lang + '/random-pick';
  const link = (slug, name) => '<a href="' + base + '/' + slug + '">' + escape(name) + '</a>';
  const topicLinks = topics.filter(slug => slug !== mode)
    .map(slug => link(slug, labels[lang][pages[slug].index])).join(' ');
  const modeLinks = modes.map(key => '<article><h2>' + link(key, copy.modes[key]) +
    '</h2><p>' + escape(copy.modeDescriptions[key]) + '</p></article>').join('');
  const body = '<main style="max-width:1100px;margin:40px auto;padding:24px;font-family:sans-serif">' +
    (mode ? '<a href="' + base + '">' + escape(copy.back) + '</a>' : '') +
    '<h1>' + escape(heading) + '</h1><p>' + escape(description) + '</p>' +
    '<nav>' + topicLinks + '</nav><nav>' + modeLinks + '</nav>' + (mode ? '' : renderGameGuide(lang,'random')) + '</main>';
  const html = template.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']*)["']|property=["']og:[^"']*["'])[^>]*>/gi, '')
    .replace(/<link\b[^>]*rel=["'](?:canonical|alternate)["'][^>]*>/gi, '')
    .replace(/<html\b[^>]*>/i, '<html lang="' + lang + '" dir="' + (lang === 'ar' ? 'rtl' : 'ltr') + '">');
  const root = /<div\s+id=["']root["']>\s*(?:<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*)?<\/div>/i;
  if (!root.test(html)) throw Error('SEO root missing');
  return html.replace(root, () => '<div id="root">' + preloadBody(body, lang) + '</div>')
    .replace('</head>', () => head + preloadHead() + '</head>');
}

module.exports = function(app, origin) {
  app.use(async (req, res, next) => {
    if (req.query.seo !== 'random-pick') return next();
    const lang = String(req.query.lang || DEFAULT_LANGUAGE);
    const mode = String(req.query.mode || '');
    if (!validPage(lang, mode)) return res.status(404).send('Not found');
    try {
      const html = renderRandomHtml(await loadSeoTemplate(origin), origin, lang, mode);
      res.setHeader('Cache-Control', 'public,s-maxage=300,stale-while-revalidate=3600');
      return res.type('html').send(html);
    } catch (error) {
      console.error('Random picker SEO', error);
      return res.status(503).send('Please try again');
    }
  });
};
module.exports.renderRandomHtml = renderRandomHtml;
