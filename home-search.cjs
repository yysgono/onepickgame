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

function searchTitles(rows, lang, term, kind, offset) {
  const groups = new Map();
  const links = hrefs(lang);
  MODES.forEach(({kind: name}, index) => {
    if (!kind || kind === name) {
      groups.set(name, {kind: name, href: links[index], label: copy[lang].titles[index], rows: []});
    }
  });
  function add(type, path, label, original, media, template = false) {
    const group = groups.get(type);
    if (!group || !label) return;
    const rank = score(label, term) || (original && score(original, term) ? 0.5 : 0);
    if (rank) group.rows.push({ href: '/' + lang + '/' + path, label, template, rank, media });
  }

  const templates = new Map(rows.templates.map(item => [item.id, item.top_nine_title_translations]));
  const sources = new Map();
  for (const cup of rows.worldcup) {
    const source = { ...cup, top_nine_title_translations: templates.get(cup.id) };
    sources.set(cup.id, source);
    add('worldcup', 'select-round/' + cup.id, titles.worldcupTitle(cup, lang), cup.title, {sourceId:cup.id});
    if (cup.is_tier_preset) {
      add('tier', 'tier-list/create/' + cup.id, titles.templateTitle(source, 'tier', lang), cup.title, {sourceId:cup.id}, true);
    }
    if (templates.has(cup.id)) {
      add('nine', 'mytop9/templates/' + cup.id, titles.templateTitle(source, 'nine', lang), cup.title, {sourceId:cup.id}, true);
    }
  }
  const linked = row => (Array.isArray(row.source_worldcup_ids) ? row.source_worldcup_ids : [])
    .map(id => sources.get(id)).filter(Boolean);
  for (const row of rows.quiz) {
    if (!quizLanguages(row).includes(lang)) continue;
    const cups = linked(row);
    add('quiz', 'quiz/' + row.id, titles.workTitle({...row, _titleSources: cups}, lang), row.title,
      {id: row.id, sourceId: cups[0]?.id});
  }
  for (const row of rows.tier) {
    const source = sources.get(row.source_worldcup_id || titles.translationMap(row.tier_labels)._sourceWorldcupId);
    add('tier', 'tier-list/' + row.id, localizedTierCardTitle(row, source ? [source] : [], lang), row.title,
      {id: row.id, sourceId: source?.id});
  }
  for (const row of rows.nine) {
    const cups = linked(row);
    add('nine', 'mytop9/' + row.id, localizedBoardTitle(row, cups, lang), row.title,
      {id: row.id, sourceId: cups[0]?.id});
  }
  for (const [mode, label] of Object.entries(random[lang].modes)) {
    add('random', 'random-pick/' + mode, label, random.en.modes[mode], {mode});
  }
  for (const [slug, topic] of Object.entries(randomTopics)) {
    add('random', 'random-pick/' + slug, randomLabels[lang][topic.index], randomLabels.en[topic.index], {mode:topic.mode}, true);
  }
  const result = [];
  for (const group of groups.values()) {
    group.rows.sort((a,b) => b.rank - a.rank || Number(b.template) - Number(a.template));
    const total = group.rows.length;
    const alias = lang === 'ko' && group.kind === 'nine' &&
      ['취향구절판', '이상형구절판', '최애구절판만들기'].includes(term.replace(/ /g, ''));
    if (total || alias || score(group.label, term)) {
      result.push({
        kind: group.kind, href: group.href, label: group.label,
        total, rows: group.rows.slice(offset, offset + pageSize)
      });
    }
  }
  return result;
}

function createSearch(readPage, cache, previews) {
  // Only title metadata is shared across queries and languages. Never read media or candidates.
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
    const groups = searchTitles(rows, lang, normalize(q), kind, Number(offset));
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
