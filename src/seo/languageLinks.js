const LANGUAGES = require('../utils/siteLanguages.json');
const languageCopy = require('../components/communityUiCopy.json');
const supported = new Set(LANGUAGES.map(([code]) => code));
const styles = '.page-language-links{box-sizing:border-box;max-width:1100px;margin:12px auto;padding:0 14px;color:#5542b8;font-size:14px;line-height:1.5}.page-language-links summary{cursor:pointer;width:fit-content;padding:8px 0}.page-language-links nav{display:flex;flex-wrap:wrap;gap:4px 12px;padding:8px 0}.page-language-links a{display:inline-block;padding:6px 0;color:inherit;text-decoration:underline}.page-language-links a[aria-current=page]{font-weight:700}';

function menuLabel(language) {
  return (languageCopy[language] || languageCopy.en).language;
}

function pageLanguageLinks(canonical, languages = LANGUAGES.map(([code]) => code)) {
  let url;
  try { url = new URL(canonical); } catch { return []; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return [];
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length && !supported.has(parts[0])) return [];
  const slug = parts.slice(1).join('/');
  const allowed = new Set(languages);
  return LANGUAGES.filter(([code]) => allowed.has(code)).map(([language, label]) => ({
    language,
    label,
    href: url.origin + (slug ? '/' + language + '/' + slug : language === 'en' ? '/' : '/' + language),
  }));
}

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function renderLanguageLinks(canonical, languages, language) {
  const links = pageLanguageLinks(canonical, languages);
  if (links.length < 2) return '';
  const label = escape(menuLabel(language));
  return '<style>' + styles + '</style><details class="page-language-links"><summary>🌐 ' + label +
    '</summary><nav aria-label="' + label + '">' + links.map(link => '<a href="' + escape(link.href) +
      '" hreflang="' + link.language + '" lang="' + link.language + '" dir="auto"' +
      (link.language === language ? ' aria-current="page"' : '') + '>' + escape(link.label) + '</a>').join('') +
    '</nav></details>';
}

module.exports = { pageLanguageLinks, renderLanguageLinks, menuLabel, styles };
