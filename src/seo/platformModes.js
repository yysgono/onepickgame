const labels = require('../components/catalog/labels.json');
const paths = require('./sitePaths');
const recentCopy = require('./recentWorldcupsCopy.json');
const searchCopy = require('./homeSearchCopy.json');
const MODES = [
  { kind: 'worldcup', headerKey: 'worldcup', slug: 'ideal-type-world-cup', icon: '🏆' },
  { kind: 'quiz', headerKey: 'quiz', slug: 'quiz', icon: '❓' },
  { kind: 'tier', headerKey: 'tier-list', slug: 'tier-list', icon: '📊' },
  { kind: 'nine', headerKey: 'top-nine', slug: 'mytop9', icon: '▦' },
  { kind: 'random', headerKey: 'random-pick', slug: 'random-pick', icon: '🎲' },
];
function hrefs(lang) { return MODES.map(mode => mode.kind === 'worldcup' ? paths.worldcupHome(lang) : '/' + lang + '/' + mode.slug); }
const VERSION = 6, LIMIT = 5;
function empty(lang) {
  return {
    version: VERSION, lang,
    groups: hrefs(lang).map((href, i) => ({
      kind: MODES[i].kind, href, rows: [], unavailable: true, hasMore: false, nextOffset: 0
    }))
  };
}
function featuredTemplates(group) {
  if (group.kind !== 'nine' && group.kind !== 'tier') return [];
  const rows = group.rows.map(row => row.template).filter(row => row?.label);
  return [...new Map(rows.map(row => [row.href, row])).values()].slice(0, 5);
}
// One set of real, localized links for the first HTML and for React.
function homeLinks(group, lang, recent = [], ninePicks) {
  if (group.kind === 'nine' && Array.isArray(ninePicks)) {
    return {heading: labels[lang].recommendedNine, links: ninePicks, preview: true};
  }
  if (group.kind !== 'worldcup') {
    return {heading: searchCopy[lang].templates, links: featuredTemplates(group)};
  }
  const shown = new Set(group.rows.map(row => row.href));
  const links = [];
  for (const row of Array.isArray(recent) ? recent : []) {
    if (!row?.label || typeof row.href !== 'string' || !row.href.startsWith('/' + lang + '/select-round/') ||
        shown.has(row.href) || /[?#]/.test(row.href)) continue;
    shown.add(row.href);
    links.push(row);
    if (links.length === 4) break;
  }
  return {heading: recentCopy[lang] || recentCopy.en, links};
}
module.exports = { homeLinks, MODES, hrefs, VERSION, LIMIT, empty, featuredTemplates };
