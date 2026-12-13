const renderGameGuide = require('./src/seo/renderGameGuide.cjs');
const { siteHome } = require('./src/seo/sitePaths.js');
const {renderToStaticMarkup} = require('react-dom/server');
const {createElement} = require('react');
const WorldcupDirectory = require('./src/components/WorldcupDirectory');
const {worldcupTitle} = require('./src/utils/contentTitle.js');
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function insertRoot(html, body) {
  const opening = /<div\b[^>]*\bid\s*=\s*(?:"root"|'root'|root(?=[\s>]))[^>]*>/i.exec(html);
  if (!opening) throw new Error('SEO shell root missing');
  const tags = /<!--[\s\S]*?-->|<\/?div\b[^>]*>/gi;
  tags.lastIndex = opening.index + opening[0].length;
  let depth = 1, tag;
  while ((tag = tags.exec(html))) {
    if (tag[0].startsWith('<!--')) continue;
    depth += /^<\//.test(tag[0]) ? -1 : 1;
    if (!depth) return html.slice(0, opening.index + opening[0].length) + body + html.slice(tag.index);
  }
  throw new Error('SEO shell root closing tag missing');
}
const {categoryLinks, navigation} = require('./src/seo/categorySeo.js');
const HOME_SHELL_COPY = require('./src/seo/homeShellCopy.json');
const PLATFORM_COPY = require('./src/seo/platformHomeCopy.json');
const TOP_NINE_COPY = require('./src/components/topNine/copy.json');
function renderHomeBody(rows, lang, copy, latest = '', {page = 1, total = rows.length, css = '', preview = page === 1, sort = 'popular'} = {}) {
  const categories = categoryLinks(lang).map(({href,label}) =>
    `<a href="${escape(href)}">${escape(label)}</a>`).join(' ');
  const ui = HOME_SHELL_COPY[lang] || HOME_SHELL_COPY.en;
  const paths = [`/${lang}/ideal-type-world-cup`, `/${lang}/quiz`, `/${lang}/tier-list`, `/${lang}/random-pick`, `/${lang}/mytop9`];
  const icons = ['🏆', '?', '▥', '⚄', '▦'];
  const navLabels = lang === 'ko'
    ? [ui.modes[0], ui.modes[2], ui.modes[1], ui.modes[3], TOP_NINE_COPY.ko.nav]
    : (PLATFORM_COPY[lang] || PLATFORM_COPY.en).titles;
  const items = rows.filter(row => /^[0-9a-f-]{36}$/i.test(row.id))
    .map(row => ({...row, title: worldcupTitle(row, lang)})).filter(row => row.title);
  const links = renderToStaticMarkup(createElement(WorldcupDirectory, {
    directory: {items, lang, page, total, preview, sort}
  }));
  return `<div id="seo-content" class="home-shell" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<style>
.home-shell{background:#fff;color:#202534;font-family:Arial,"Noto Sans",sans-serif;min-height:100vh;line-height:1.65}
.home-shell *{box-sizing:border-box}.home-shell a{color:inherit;text-decoration:none}.home-shell a:focus-visible{outline:3px solid #5542b8;outline-offset:4px}
.home-shell-header{display:flex;align-items:stretch;border-bottom:2px solid #dce1e9;padding:0 32px;min-height:134px}
.home-shell-brand{display:flex;align-items:center;gap:12px;flex:1;font-size:30px;font-weight:800;font-style:italic}.home-shell-brand img{width:72px;height:72px;border-radius:50%;object-fit:contain}
.home-shell-nav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));width:60%}.home-shell-nav a{display:flex;flex-direction:column;justify-content:center;align-items:center;padding:18px 10px;text-align:center;font-size:24px;font-weight:700;border-inline-start:1px solid #edf0f4;line-height:1.4}.home-shell-nav a:first-child{background:#f97316;color:white}.home-shell-nav span{font-size:35px;margin-bottom:10px}
.home-shell-summary{max-width:1060px;margin:0 auto 18px;padding:0 24px;text-align:center;font-size:18px;font-weight:500;line-height:1.5;min-height:54px;color:#596579}
.home-shell-site-intro{margin:0 auto 8px;text-align:center;color:#596579;font-size:17px;font-weight:600;line-height:1.35}
.home-shell-main{max-width:1100px;margin:auto;padding:20px 24px 48px}.home-shell-intro{text-align:center;margin:0 auto 24px}.home-shell-intro h1{font-size:38px;line-height:1.35;margin:0 0 10px;font-weight:800}.home-shell-create{display:inline-flex;align-items:center;justify-content:center;background:#f97316;color:white!important;width:360px;max-width:100%;min-height:56px;padding:12px 20px;border-radius:10px;font-size:20px;font-weight:750}
@media(min-width:701px){.home-shell-main{padding-block-start:40px}.home-shell-site-intro{display:grid;place-items:center;min-height:40px;margin-block-start:-40px;margin-block-end:0}}
@media(max-width:1100px){.home-shell-header{flex-direction:column;padding:0 24px}.home-shell-brand{padding:16px 0}.home-shell-brand img{width:56px;height:56px}.home-shell-nav{width:100%}.home-shell-nav a{font-size:19px;min-height:100px}}
@media(max-width:600px){.home-shell-header{padding:0 12px}.home-shell-brand{justify-content:center;font-size:24px}.home-shell-brand img{width:40px;height:40px}.home-shell-nav a{font-size:15px;padding:12px 5px;min-height:90px}.home-shell-nav span{font-size:27px}.home-shell-summary{padding:0 4px;font-size:16px;min-height:72px;margin:10px auto 18px}.home-shell-main{padding:26px 12px 36px}.home-shell-intro h1{font-size:30px}.home-shell-create{font-size:18px;min-height:52px}}
@media(max-width:599px){.home-shell-main [data-discovery="latest-worldcups"]{display:none}}
${css}
</style>
<header class="home-shell-header"><a class="home-shell-brand" href="${siteHome(lang)}"><img src="/ui/onepick-logo-v78.webp" alt="OnePickGame" width="72" height="72">One Pick Game</a><nav class="home-shell-nav">${navLabels.map((name,i)=>`<a href="${paths[i]}"${i===0?' aria-current="page"':''}><span aria-hidden="true">${icons[i]}</span>${escape(name)}</a>`).join('')}</nav></header>
<main class="${preview ? 'home-shell-main' : 'cup-directory-page'}">${preview ? `<section class="home-shell-intro"><h1>🏆 ${escape(copy.heading || ui.modes[0])}</h1><p class="home-shell-summary">${escape(copy.modeIntro || copy.description || "")}</p><a class="home-shell-create" href="/${lang}/worldcup-maker">＋ ${escape(ui.create)}</a></section>` : ''}${links}${latest}<nav class="worldcup-categories" aria-label="${escape(navigation[lang].category)}">${categories}</nav>${preview ? renderGameGuide(lang,'worldcup') : ''}</main></div>`;
}
function verifyHome(html) {
  if (!/id="seo-content"/.test(html) || (html.match(/<title\b/gi)||[]).length !== 1 || !/<link\b[^>]*rel=["']canonical["']/i.test(html)) throw new Error('Home SEO output incomplete');
  return html;
}
module.exports = {insertRoot, renderHomeBody, verifyHome};
