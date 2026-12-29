// Server-only. Static require paths keep these resources in the server deployment,
// without putting every language in the browser's initial JavaScript.
const { translationAsset, languages } = require('./translation-assets.cjs');
const { DEFAULT_LANGUAGE, languageInPath } = require('./src/seo/sitePaths.js');
const { affiliateMarket } = require('./affiliate-country.cjs');
const supported = new Set(['en', ...languages]);
function languageFor(req, html) {
  const routeLanguage = languageInPath(req.path)
    || (req.path === '/' && !req.query?.seo ? DEFAULT_LANGUAGE : undefined);
  const rewriteLanguage = languageInPath('/' + String(req.query?.path || '').replace(/^\/+/, ''));
  const documentLanguage = /<html\b[^>]*\slang=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(html);
  const candidates = [routeLanguage, rewriteLanguage, req.query?.lang,
    documentLanguage?.[1] || documentLanguage?.[2] || documentLanguage?.[3]];
  return candidates.find(value => supported.has(value)) || DEFAULT_LANGUAGE;
}
// A blocking classic script runs before CRA's deferred application bundle.
// Its content-hashed URL can be reused across pages without repeating the JSON
// in each dynamic HTML response. English is already in the fallback bundle.
function injectInitialTranslations(html, language) {
  if (!/<\/head>/i.test(html) || /id=["']onepick-initial-translations["']/.test(html)) return html;
  const asset = translationAsset(language);
  if (!asset) return html;
  // Start all three downloads together. The loader executes the translation
  // script before React, including on a missing or invalid Pages response.
  const entry = '<script id="opg-pages-entry"';
  if (html.includes(entry)) {
    return html.replace(entry + '>', () =>
      `${entry} data-language="${language}" data-translation="${asset.url}" data-hash="${asset.integrity}">`);
  }
  return html.replace(/<\/head>/i, () => `<script id="onepick-initial-translations" data-language="${language}" src="${asset.url}"></script></head>`);
}
function initialTranslationsMiddleware(req, res, next) {
  const send = res.send;
  res.send = function (body) {
    const contentType = String(this.getHeader('Content-Type') || '');
    if (typeof body === 'string' && (!contentType || /text\/html/i.test(contentType)) && /^\s*(?:<!doctype[^>]*>\s*)?<html\b/i.test(body)) {
      const lang = languageFor(req, body);
      const dir = lang === 'ar' ? 'rtl' : 'ltr';
      const market = affiliateMarket(req, this);
      const hint = market ? ` data-affiliate-market="${market}"` : '';
      body = body.replace(/<html\b([^>]*)>/i, (_, attributes) =>
        `<html lang="${lang}" dir="${dir}"${attributes.replace(/\s+(?:lang|dir)=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')}${hint}>`
      );
      body = injectInitialTranslations(body, lang);
    }
    return send.call(this, body);
  };
  next();
}
module.exports = { injectInitialTranslations, initialTranslationsMiddleware, languageFor };
