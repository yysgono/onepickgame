const paths = require('./sitePaths');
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
  if (group.kind !== 'nine') return [];
  const rows = group.rows.map(row => row.template).filter(row => row?.label);
  return [...new Map(rows.map(row => [row.href, row])).values()].slice(0, 5);
}
module.exports = { MODES, hrefs, VERSION, LIMIT, empty, featuredTemplates };
