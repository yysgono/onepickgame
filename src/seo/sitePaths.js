const DEFAULT_LANGUAGE = 'ko';
const WORLDCUP_SLUG = 'ideal-type-world-cup';
const LANGUAGES = require('../utils/siteLanguages.json').map(([code]) => code);
const LEGACY_PAGES = [
  'notice', 'notices', 'privacy-policy', 'terms-of-service',
  'suggestions-board', 'login', 'signup', 'find-id', 'find-pw',
];

function language(value) {
  const code = String(value || '').trim().toLowerCase().split(/[-_]/)[0];
  return LANGUAGES.includes(code) ? code : DEFAULT_LANGUAGE;
}

function languageInPath(path) {
  const code = String(path || '').split('/')[1]?.toLowerCase();
  return LANGUAGES.includes(code) ? code : undefined;
}

function worldcupHome(value) { return `/${language(value)}/${WORLDCUP_SLUG}`; }
function siteHome(value) {
  const code = language(value);
  return code === DEFAULT_LANGUAGE ? '/' : `/${code}`;
}
function isWorldcupHome(path) { return /^\/[a-z]{2}\/ideal-type-world-cup\/?$/i.test(path || ''); }
function isSiteHome(path) { return !path || path === '/' || (/^\/[a-z]{2}\/?$/i.test(path) && Boolean(languageInPath(path))); }

function localizedPath(path, value) {
  const code = language(value);
  if (isSiteHome(path)) return siteHome(code);
  const suffix = languageInPath(path) ? path.split('/').slice(2).join('/') : path.replace(/^\/+/, '');
  return `/${code}/${suffix}`;
}

function legacyLanguagePath(path) {
  const parts = path.replace(/\/+$/, '').split('/');
  const code = languageInPath(path);
  if (code && parts.length === 4 && parts[2] === 'category' && parts[3] === 'animals_plants') {
    return `/${code}/category/animals-plants`;
  }
  if (parts.length === 3 && code && parts[2] === 'notice') return `/${code}/notices`;
  if (parts.length !== 2 || !LEGACY_PAGES.includes(parts[1])) return undefined;
  const slug = parts[1] === 'notice' ? 'notices' : parts[1];
  return `/${DEFAULT_LANGUAGE}/${slug}`;
}

function defaultAlternateLanguage(available) {
  return [DEFAULT_LANGUAGE, 'en'].find(code => available.includes(code));
}

module.exports = {
  DEFAULT_LANGUAGE, LANGUAGES, WORLDCUP_SLUG, language, languageInPath, siteHome, worldcupHome,
  isWorldcupHome, isSiteHome, localizedPath, defaultAlternateLanguage, LEGACY_PAGES, legacyLanguagePath,
};
