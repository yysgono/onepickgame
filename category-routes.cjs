const {renderLegalPolicy}=require('./legal-policy-render.cjs');
const { loadSeoTemplate } = require('./seo-template.cjs');
const { getCategorySeo, parseCategoryPage, pageLinks, CATEGORY_PAGE_SIZE } = require('./src/seo/categorySeo.js');
const { getPrivatePageSeo } = require('./src/seo/privatePageSeo.js');
const paths = require('./spa-paths.json');
const sitePaths = require('./src/seo/sitePaths.js');
const { DEFAULT_LANGUAGE, LANGUAGES: languages } = sitePaths;
const escape = value => String(value || '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const knownPaths = paths.map(path => new RegExp('^' + path.split('/').map(part => part === '*' ? '.*' : part.startsWith(':') ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('/') + '/?$'));
function isKnownPath(path) {
  path = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (!knownPaths.some(pattern => pattern.test(path))) return false;
  const first = path.split('/')[1];
  if (paths.some(route => !route.includes(':') && !route.includes('*') && route === path)) return true;
  return first === 'quiz' || languages.includes(first);
}
function cleanHead(html) {
  return html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']*)["']|property=["']og:[^"']*["'])[^>]*>/gi, '')
    .replace(/<link\b[^>]*rel=["'](?:canonical|alternate)["'][^>]*>/gi, '');
}
function inject(html, head, body, lang) {
  html = cleanHead(html).replace(/<html\b[^>]*>/i, `<html lang="${escape(lang)}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`);
  html = html.replace('</head>', () => head + '\n</head>');
  const root = /<div\s+id=["']root["']>\s*(?:<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*)?<\/div>/i;
  if (!root.test(html)) throw new Error('SEO template root missing');
  return html.replace(root, () => `<div id="root">${body}</div>`);
}
async function notFound(res, origin, lang) {
  const html = await loadSeoTemplate(origin);
  const title = lang === 'ko' ? '페이지를 찾을 수 없습니다' : 'Page not found';
  const home = sitePaths.siteHome(lang);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(404).send(inject(html, `<title>${title} | OnePickGame</title><meta data-rh="true" name="robots" content="noindex, follow">`, `<main style="max-width:800px;margin:60px auto;padding:24px"><h1>404 · ${title}</h1><a href="${home}">${lang === 'ko' ? '홈으로 돌아가기' : 'Back to home'}</a></main>`, lang));
}
module.exports = (app, client, origin, discovery = require('./content-discovery.cjs').createDiscovery(client), directoryCss = '') => {
  app.use(async (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method)) return next();
    const directCategory = !req.query.seo && /^\/([a-z]{2})\/category\/([^/]+)\/?$/.exec(req.path);
    const type = directCategory ? 'category' : String(req.query.seo || '');
    const categoryLang = directCategory?.[1] || String(req.query.lang || DEFAULT_LANGUAGE);
    const slug = directCategory?.[2] || String(req.query.category || '');
    const rawPath = type === 'category'
      ? `/${categoryLang}/category/${slug}`
      : '/' + String(req.query.path || req.path || '').replace(/^\/+/, '');
    const legacyPath = (!type || type === 'spa' || type === 'category') && sitePaths.legacyLanguagePath(rawPath);
    if (legacyPath) {
      const query = new URL(req.originalUrl || rawPath, origin).searchParams;
      if (type === 'spa') {
        query.delete('seo');
        query.delete('path');
      } else if (type === 'category' && !directCategory) {
        query.delete('seo');
        query.delete('lang');
        query.delete('category');
      }
      return res.redirect(308, legacyPath + (query.size ? '?' + query : ''));
    }
    const accountPath = /^\/(?:([a-z]{2})\/)?(find-id|find-pw|reset-password)\/?$/.exec(rawPath);
    if (type !== 'category' && type !== 'spa' && !(!type && accountPath)) return next();
    const requestedLang = type === 'category' ? categoryLang : sitePaths.languageInPath(rawPath);
    const lang = sitePaths.language(requestedLang);
    try {
      if (type !== 'category' && accountPath && (!accountPath[1] || languages.includes(accountPath[1]))) {
        const page = accountPath[2];
        const copy = require('./src/components/passwordResetCopy.json')[lang];
        const title = page === 'reset-password' ? copy.save : page === 'find-pw' ? copy.findPw : copy.findId;
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Referrer-Policy', 'no-referrer');
        const head = `<title data-rh="true">${escape(title)} | OnePickGame</title><meta data-rh="true" name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">`;
        return res.send(inject(await loadSeoTemplate(origin), head, `<main><h1>${escape(title)}</h1></main>`, lang));
      }
      if (type === 'spa') {
        const legalMatch = /^\/([a-z]{2})\/(privacy-policy|terms-of-service)\/?$/.exec(rawPath);
        if (legalMatch && languages.includes(legalMatch[1])) {
          const legal = renderLegalPolicy(legalMatch[1], legalMatch[2], origin);
          const template = await loadSeoTemplate(origin);
          res.setHeader('Cache-Control', 'no-store');
          return res.send(inject(template, legal.head, legal.body, legal.lang));
        }
        if (!isKnownPath(rawPath)) return await notFound(res, origin, lang);
        const html = await loadSeoTemplate(origin);
        res.setHeader('Cache-Control', 'no-store');
        if (/^\/(?:[a-z]{2}\/)?(?:admin|admin-stats|manage|backup|recent-worldcups|signup|login|edit-worldcup\/[^/]+)\/?$/.test(rawPath)) {
          res.setHeader('Cache-Control', 'private, no-store');
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }
        const privatePage = rawPath.replace(/\/+$/, '') === `/${lang}/my-worldcups` ? 'my-worldcups' : rawPath.replace(/\/+$/, '') === `/${lang}/worldcup-maker` ? 'worldcup-maker' : '';
        if (privatePage) {
          const meta = getPrivatePageSeo(lang, privatePage);
          const canonical = `${origin}/${lang}/${privatePage}`;
          const head = `<title data-rh="true">${escape(meta.title)}</title><meta data-rh="true" name="description" content="${escape(meta.description)}"><meta data-rh="true" name="robots" content="noindex, follow"><link data-rh="true" rel="canonical" href="${canonical}">`;
          res.setHeader('X-Robots-Tag', 'noindex, follow');
          return res.send(inject(html, head, '<div class="loading-screen" role="status">Loading...</div>', lang));
        }
        return res.send(html);
      }
      const page = parseCategoryPage(req.query.page);
      const meta = getCategorySeo(requestedLang, slug, page);
      if (!page || !meta) return await notFound(res, origin, lang);
      const directory = meta.collection ? await discovery.directory(lang,1,{topic:slug}) : null;
      const {items: data, total} = directory || await discovery.worldcupCategory(meta.key, page, CATEGORY_PAGE_SIZE);
      if (directory && !data.length) return await notFound(res, origin, lang);
      if (page > 1 && !data.length) return await notFound(res, origin, lang);
      const paging = directory ? '' : pageLinks(lang,slug,page,total).map(({href,label,current,rel}) => {
        if (current) return `<strong aria-current="page">${escape(label)}</strong>`;
        return `<a href="${escape(href)}"${rel ? ' rel="'+rel+'"' : ''}>${escape(label)}</a>`;
      }).join(' ');
      const canonical = `${origin}/${lang}/${meta.slug}`;
      const image = `${origin}/ogimg.png`;
      const links = directory ? '' : (data || []).map(cup => {
        const title = require('./src/utils/contentTitle.js').worldcupTitle(cup,lang) || 'World Cup';
        return `<li><a href="${origin}/${lang}/select-round/${encodeURIComponent(cup.id)}">${escape(title)}</a></li>`;
      }).join('');
      const head = `<title>${escape(meta.title)}</title><meta data-rh="true" name="description" content="${escape(meta.description)}"><meta data-rh="true" name="robots" content="index, follow, max-image-preview:large"><link data-rh="true" rel="canonical" href="${canonical}">`
        + languages.map(language => `<link data-rh="true" rel="alternate" hreflang="${language}" href="${origin}/${language}/${meta.slug}">`).join('')
        + `<link data-rh="true" rel="alternate" hreflang="x-default" href="${origin}/${DEFAULT_LANGUAGE}/${meta.slug}"><meta data-rh="true" property="og:type" content="website"><meta data-rh="true" property="og:title" content="${escape(meta.title)}"><meta data-rh="true" property="og:description" content="${escape(meta.description)}"><meta data-rh="true" property="og:url" content="${canonical}"><meta data-rh="true" property="og:image" content="${image}"><meta data-rh="true" name="twitter:card" content="summary_large_image"><meta data-rh="true" name="twitter:title" content="${escape(meta.title)}"><meta data-rh="true" name="twitter:description" content="${escape(meta.description)}"><meta data-rh="true" name="twitter:image" content="${image}">`;
      const body = directory
        ? '<style>' + directoryCss + '</style><main class="cup-directory-page">' +
          require('react-dom/server').renderToStaticMarkup(
            require('react').createElement(require('./src/components/WorldcupDirectory'), {directory})
          ) + '</main>'
        : `<main style="max-width:1000px;margin:32px auto;padding:24px;line-height:1.7"><a href="${sitePaths.worldcupHome(lang)}">${escape(require('./src/seo/worldcupHomeCopy.json')[lang].heading)}</a><h1>${escape(meta.label)}</h1><p>${escape(meta.description)}</p><ul>${links}</ul>${paging ? '<nav>'+paging+'</nav>' : ''}</main>`;
      let html = inject(await loadSeoTemplate(origin), head, body, lang);
      if (directory) {
        const snapshot = JSON.stringify(directory).replace(/</g, '\\u003c');
        html = html.replace('</body>', () => '<script type="application/json" id="worldcup-directory-data">' +
          snapshot + '</script></body>');
      }
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      return res.send(html);
    } catch (error) {
      console.error('Category/SPA HTML unavailable:', error.message);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).send('Temporarily unavailable');
    }
  });
};
module.exports.isKnownPath = isKnownPath;


