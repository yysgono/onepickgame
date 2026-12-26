const labels = require('../components/catalog/labels.json');
const paths = require('./sitePaths');
const recentCopy = require('./recentWorldcupsCopy.json');
const searchCopy = require('./homeSearchCopy.json');
// The locale files have stable slots. Only this list controls display order.
const MODES = [
  { kind: 'worldcup', copyIndex: 0, headerKey: 'worldcup', headerIcon: 'trophy', slug: 'ideal-type-world-cup', icon: '🏆' },
  { kind: 'nine', copyIndex: 3, headerKey: 'top-nine', headerIcon: 'grid', slug: 'mytop9', icon: '▦' },
  { kind: 'tier', copyIndex: 2, headerKey: 'tier-list', headerIcon: 'chart', slug: 'tier-list', icon: '📊' },
  { kind: 'quiz', copyIndex: 1, headerKey: 'quiz', headerIcon: 'question', slug: 'quiz', icon: '❓' },
  { kind: 'random', copyIndex: 4, headerKey: 'random-pick', headerIcon: 'dice', slug: 'random-pick', icon: '🎲' },
];
const translations = require('./platformHomeCopy.json');
const COPY = {};
Object.keys(translations).forEach(lang => {
  const text = translations[lang];
  const copy = Object.assign({}, text);
  for (const field of ['titles', 'descriptions', 'summaries', 'descriptionLines']) {
    copy[field] = MODES.map(mode => text[field][mode.copyIndex]);
  }
  COPY[lang] = copy;
});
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
const pickHeadings = {
  ko:'추천', en:'Featured', ja:'おすすめ', zh:'精选', es:'Destacados', fr:'Notre sélection',
  vi:'Đề xuất', de:'Empfehlungen', ru:'Рекомендуем', id:'Rekomendasi', pt:'Destaques',
  hi:'सुझाव', tr:'Önerilenler', th:'แนะนำ', ar:'مختارات', bn:'সুপারিশ', it:'In evidenza',
  pl:'Polecane', nl:'Aanbevolen', cs:'Doporučujeme'
};
function extraLinks(group,lang,data) {
  const section = {worldcup:'select-round', quiz:'quiz', nine:'mytop9/templates'}[group.kind];
  const rows = data?.featuredLinks?.[group.kind];
  if (!section || !Array.isArray(rows)) return [];
  const prefix = '/'+lang+'/'+section+'/';
  const shown = new Set([...group.rows,...(data.recentGames || []),...(data.ninePicks || [])].map(row=>row.href));
  return rows.filter(row=>{
    if (!row?.label || typeof row.href !== 'string' || !row.href.startsWith(prefix) || shown.has(row.href) ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(row.href.slice(prefix.length))) return false;
    shown.add(row.href);
    return true;
  }).slice(0,4);
}
module.exports = { extraLinks, pickHeadings, homeLinks, MODES, COPY, hrefs, VERSION, LIMIT, empty, featuredTemplates };
