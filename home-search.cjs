const { MODES, hrefs } = require('./src/seo/platformModes');
const { LANGUAGES } = require('./src/seo/sitePaths');
const copy = require('./src/seo/platformHomeCopy.json');
const random = require('./src/components/randomPick/randomPickCopy.json');
const randomTopics = require('./src/components/randomPick/recommendationPages.json');
const randomLabels = require('./src/components/randomPick/homeRecommendationLabels.json');
const titles = require('./src/utils/contentTitle');
const { quizLanguages } = require('./src/seo/quizLanguages');
const { localizedTierCardTitle } = require('./src/seo/tierCardTitles');
const { localizedBoardTitle } = require('./src/components/topNine/localizedBoardTitleCore');

const fields = {
  worldcup: 'id,title,title_translations,original_language,is_tier_preset,tier_preset_title_translations',
  quiz: 'id,title,title_translations,original_language,content_languages,source_worldcup_ids',
  tier: 'id,title,title_translations,original_language,tier_labels,source_worldcup_id',
  nine: 'id,title,title_is_custom,source_worldcup_ids',
  templates: 'id,top_nine_title_translations'
};
const pageSize = 5;
const cataloguePageSize = 500;

function normalize(text) {
  return String(text || '').normalize('NFKC').toLowerCase().replace(/[\s\u200b]+/g, ' ').trim();
}

function score(label, term) {
  const text = normalize(label).replace(/ /g, '');
  const compact = term.replace(/ /g, '');
  if (text === compact) return 4;
  if (text.startsWith(compact)) return 3;
  if (text.includes(compact)) return 2;
  return term.split(' ').every(word => text.includes(word)) ? 1 : 0;
}

function count(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function searchTitles(rows, lang, term, kind) {
  const groups = new Map();
  const templateViews = {tier: new Map(), nine: new Map()};
  const links = hrefs(lang);
  MODES.forEach(({kind: name}, index) => {
    if (!kind || kind === name) {
      groups.set(name, {kind: name, href: links[index], label: copy[lang].titles[index], rows: []});
    }
  });
  function add(type, path, label, original, media, {template = false, popularity = 0} = {}) {
    const group = groups.get(type);
    if (!group || !label) return;
    const rank = score(label, term) || (original && score(original, term) ? 0.5 : 0);
    if (rank) group.rows.push({ href: '/' + lang + '/' + path, label, template, rank, media, popularity });
  }

  const templates = new Map(rows.templates.map(item => [item.id, item.top_nine_title_translations]));
  const sources = new Map();
  for (const cup of rows.worldcup) {
    const source = { ...cup, top_nine_title_translations: templates.get(cup.id) };
    sources.set(cup.id, source);
    add('worldcup', 'select-round/' + cup.id, titles.worldcupTitle(cup, lang), cup.title, {sourceId:cup.id});
    // templateTitle already inherits the cup title when appropriate. A separate
    // cup-title match would surface unrelated templates with their own titles.
    if (cup.is_tier_preset) {
      add('tier', 'tier-list/create/' + cup.id, titles.templateTitle(source, 'tier', lang), null, {sourceId:cup.id}, {template:true});
    }
    if (templates.has(cup.id)) {
      add('nine', 'mytop9/templates/' + cup.id, titles.templateTitle(source, 'nine', lang), null, {sourceId:cup.id}, {template:true});
    }
  }
  const linked = row => (Array.isArray(row.source_worldcup_ids) ? row.source_worldcup_ids : [])
    .map(id => sources.get(id)).filter(Boolean);
  for (const row of rows.quiz) {
    if (!quizLanguages(row).includes(lang)) continue;
    const cups = linked(row);
    add('quiz', 'quiz/' + row.id, titles.workTitle({...row, _titleSources: cups}, lang), row.title,
      {id: row.id, sourceId: cups[0]?.id}, {popularity: count(row.play_count)});
  }
  // Templates have no separate counter. Sum public work views per source,
  // including works whose creators chose a different title.
  for (const row of rows.tier) {
    const source = sources.get(row.source_worldcup_id || titles.translationMap(row.tier_labels)._sourceWorldcupId);
    const views = count(row.view_count);
    if (source) templateViews.tier.set(source.id, (templateViews.tier.get(source.id) || 0) + views);
    add('tier', 'tier-list/' + row.id, localizedTierCardTitle(row, source ? [source] : [], lang), row.title,
      {id: row.id, sourceId: source?.id}, {popularity: views});
  }
  for (const row of rows.nine) {
    const cups = linked(row);
    const views = count(row.view_count);
    for (const cup of new Set(cups)) {
      templateViews.nine.set(cup.id, (templateViews.nine.get(cup.id) || 0) + views);
    }
    add('nine', 'mytop9/' + row.id, localizedBoardTitle(row, cups, lang), row.title,
      {id: row.id, sourceId: cups[0]?.id}, {popularity: views});
  }
  for (const [mode, label] of Object.entries(random[lang].modes)) {
    add('random', 'random-pick/' + mode, label, random.en.modes[mode], {mode});
  }
  for (const [slug, topic] of Object.entries(randomTopics)) {
    add('random', 'random-pick/' + slug, randomLabels[lang][topic.index], randomLabels.en[topic.index], {mode:topic.mode}, {template:true});
  }
  const result = [];
  for (const group of groups.values()) {
    const views = templateViews[group.kind];
    if (views) {
      for (const row of group.rows) {
        if (row.template) row.popularity = views.get(row.media.sourceId) || 0;
      }
    }
    const total = group.rows.length;
    const alias = lang === 'ko' && group.kind === 'nine' &&
      ['취향구절판', '이상형구절판', '최애구절판만들기'].includes(term.replace(/ /g, ''));
    if (total || alias || score(group.label, term)) {
      result.push({...group, total});
    }
  }
  return result;
}

async function rankPage(group, offset, loadPlayCounts) {
  if (group.total > 1 && (group.kind === 'worldcup' || group.kind === 'random')) {
    // Keep title matches usable if the optional play counter times out.
    const plays = await loadPlayCounts(group.kind).catch(() => new Map());
    for (const row of group.rows) {
      row.popularity = count(plays.get(row.media.sourceId || row.media.mode));
    }
  }
  group.rows.sort((a, b) => b.popularity - a.popularity || b.rank - a.rank ||
    Number(b.template) - Number(a.template));
  group.rows = group.rows.slice(offset, offset + pageSize);
}

function createSearch(readPage, cache, previews, loadPlayCounts) {
  // Share only title metadata and counters across queries and languages.
  function catalogue(type) {
    return cache('home-search:' + type, async () => {
      const signal = AbortSignal.timeout(6500);
      const rows = [];
      let after = null;
      for (;;) {
        const page = await readPage(type, fields[type], after, cataloguePageSize, signal);
        rows.push(...page.rows);
        if (!page.next) return rows;
        if (after && page.next <= after) throw Error('INVALID_SEARCH_PAGE');
        after = page.next;
      }
    });
  }
  return async function search(req, res) {
    const {lang, q, kind = '', offset = '0'} = req.query;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    if (!LANGUAGES.includes(lang) || typeof q !== 'string' || !normalize(q) || q.length > 100 ||
        (kind !== '' && !MODES.some(mode => mode.kind === kind)) ||
        typeof offset !== 'string' || !/^\d{1,7}$/.test(offset) || (!kind && offset !== '0')) {
      return res.status(400).json({error: 'INVALID_SEARCH'});
    }
    const types = !kind ? Object.keys(fields) : {
      worldcup: ['worldcup'], quiz: ['worldcup', 'quiz'], tier: ['worldcup', 'tier'],
      nine: ['worldcup', 'templates', 'nine'], random: []
    }[kind];
    const responses = await Promise.allSettled(types.map(catalogue));
    const rows = {worldcup: [], quiz: [], tier: [], nine: [], templates: []};
    types.forEach((type, i) => { rows[type] = responses[i].value || []; });
    const partial = responses.some(item => item.status === 'rejected');
    const groups = searchTitles(rows, lang, normalize(q), kind);
    await Promise.all(groups.map(group => rankPage(group, Number(offset), loadPlayCounts)));
    const media = await previews(groups);
    for (const group of groups) {
      group.rows = group.rows.map(({href, label, template, media: ref}) => ({
        href, label, template, ...media(group.kind, ref)
      }));
    }
    return res.json({groups, partial});
  };
}

module.exports = { createSearch };
