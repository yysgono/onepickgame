const {searchLabel} = require('./src/seo/homeSearchTerms');
const {tierAliasSource} = require('./src/utils/tierSearchAliases');
const searchTiming = require('./home-search-timing.cjs');
const { createHash } = require('node:crypto');
const { MODES, hrefs, COPY: copy } = require('./src/seo/platformModes');
const { LANGUAGES } = require('./src/seo/sitePaths');
const discoveryCopy = require('./src/seo/templateDiscoveryCopy.json');
const random = require('./src/components/randomPick/randomPickCopy.json');
const randomTopics = require('./src/components/randomPick/recommendationPages.json');
const randomLabels = require('./src/components/randomPick/homeRecommendationLabels.json');
const titles = require('./src/utils/contentTitle');
const { quizLanguages } = require('./src/seo/quizLanguages');
const { tierTitleResolver } = require('./src/seo/tierCardTitles');
const { localizedBoardTitle } = require('./src/components/topNine/localizedBoardTitleCore');
const { recommendationTitle } = require('./src/components/topNine/templateCatalog');

// Verified public creation pages that are not promoted in the preset catalogue.
// Only used for search when the source is present in the public World Cup feed.
const extraNinePages = new Map([
  ['2f45d825-dbd7-4645-8c81-bc9faf44b1bf', {
    ko:'최애 소설 구절판 만들기', en:'My Top 9 Novels', ja:'好きな小説ベスト9', zh:'最爱小说九宫格',
    es:'Mis 9 novelas favoritas', fr:'Mes 9 romans préférés', vi:'9 tiểu thuyết yêu thích của tôi',
    de:'Meine 9 Lieblingsromane', ru:'Мои 9 любимых романов', id:'9 Novel Favoritku',
    pt:'Meus 9 romances favoritos', hi:'मेरे 9 पसंदीदा उपन्यास', tr:'En Sevdiğim 9 Roman',
    th:'นิยาย 9 เรื่องโปรดของฉัน', ar:'رواياتي التسع المفضلة', bn:'আমার প্রিয় ৯টি উপন্যাস',
    it:'I miei 9 romanzi preferiti', pl:'Moje 9 ulubionych powieści', nl:'Mijn 9 favoriete romans',
    cs:'Mých 9 oblíbených románů'
  }]
]);
// Search synonyms only. Never replace the saved book template title.
const nineAliases = new Map([
  ['e2b48f98-cd16-47b8-ae70-a27c93a9034c', {ko:'소설', en:'novels', ja:'小説', zh:'小说'}]
]);

const fields = {
  worldcup: 'id,title,title_translations,original_language,is_tier_preset,tier_preset_title_translations',
  quiz: 'id,title,title_translations,original_language,content_languages,source_worldcup_ids',
  tier: 'id,title,title_translations,original_language,tier_labels,source_worldcup_id',
  nine: 'id,title,title_is_custom,source_worldcup_ids',
  templates: 'id,top_nine_title_translations'
};
const pageSize = 5;
const cataloguePageSize = 1000;
const middleId = '80000000-0000-0000-0000-000000000000';

const {gameTitleRank, normalizeTitle: normalize} = require('./src/utils/gameTitleRank');

// The short game name is also a substring of unrelated titles (브롤스타즈).
// Look for a complete name in any existing translation. Never alter the label,
// the recorded query or the candidate lookup.
const leagueQueries = new Set(['롤', 'lol', '리그오브레전드', 'leagueoflegends']);
const leagueName = /(?:^|[\s\p{P}])(?:롤|lol)(?=$|[\s\p{P}])|리그 *오브 *레전드|\bleague *of *legends\b/u;
const aliasRank = 15;

function score(text, query) {
  const flat = text.replace(/ /g, '');
  const specificity = flat === query.compact ? 4 : flat.startsWith(query.compact) ? 3 :
    flat.includes(query.compact) ? 2 : Number(query.words.every(word => flat.includes(word)));
  if (!specificity) return 0;
  // Keep joined names (One Piece => onepiece), but don't invent a Latin
  // keyword from the tail and start of unrelated words (Sepak Bola => kbo).
  if (query.joined && !text.includes(query.term) && !query.joined.test(text)) return 0;
  return 10 * Math.max(1, gameTitleRank(text, query.term)) + specificity;
}

// Resolve the same public titles as the cards. Index each distinct spelling once
// per catalogue snapshot, without caching user queries or exposing extra fields.
const titleIndexes = new WeakMap();
function titleIndex(record, key, resolve, original, sources, templates) {
  let indexes = titleIndexes.get(record);
  if (!indexes) titleIndexes.set(record, indexes = new Map());
  const cached = indexes.get(key);
  if (cached && cached.sources === sources && cached.templates === templates) return cached;

  const byLanguage = new Map(), distinct = new Map();
  function include(label) {
    if (typeof label !== 'string' || !label.trim()) return;
    if (!distinct.has(label)) {
      distinct.set(label, {label, text: normalize(label)});
    }
    return distinct.get(label);
  }
  for (const code of LANGUAGES) byLanguage.set(code, include(resolve(code)));
  include(original);
  const index = {sources, templates, byLanguage, variants: [...distinct.values()]};
  indexes.set(key, index);
  return index;
}

const rankTier = rank => rank === aliasRank ? 1.5 : Math.floor(rank / 10);

function matchTitle(index, lang, query) {
  const current = index.byLanguage.get(lang);
  const english = index.byLanguage.get('en');
  let best;
  for (const entry of new Set([current, english, ...index.variants])) {
    if (!entry) continue;
    if (query.words.length === 1 && !entry.text.includes(query.term[0])) continue;
    const rank = score(entry.text, query);
    if (rank && (!best || rankTier(rank) > rankTier(best.rank))) best = {label: current?.label || entry.label, rank, local: entry === current};
    if (rankTier(rank) === 2) break;
  }
  if (query.league && (!best || best.rank < aliasRank)) {
    if (index.league === undefined) index.league = index.variants.find(entry => leagueName.test(entry.text)) || null;
    if (index.league) return {label: (current || english || index.league).label, rank: aliasRank};
  }
  return best;
}

function count(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function searchTitles(rows, lang, term, kind, candidateIds, primaryOnly = false) {
  const query = {term, compact: term.replace(/ /g, ''), words: term.split(' ')};
  query.league = leagueQueries.has(query.compact);
  if (/^[a-z0-9]+$/.test(term)) {
    query.joined = new RegExp('(?:^|[^a-z0-9])' + [...term].join(' ?'));
  }
  const aliasSource = tierAliasSource(term);
  const groups = new Map();
  const templateViews = {tier: new Map(), nine: new Map()};
  const links = hrefs(lang);
  MODES.forEach(({kind: name}, index) => {
    if (primaryOnly && name !== 'worldcup' && name !== 'quiz') return;
    if (!kind || kind === name) {
      groups.set(name, {kind: name, href: links[index], label: copy[lang].titles[index], rows: []});
    }
  });
  function add(type, path, record, resolve, media, {template = false, popularity = 0} = {}) {
    const group = groups.get(type);
    if (!group) return;
    // A refreshed source or template catalogue invalidates dependent work titles.
    const index = titleIndex(record, path, resolve, template ? null : record.title,
      type !== 'random' && type !== 'worldcup' && !template ? rows.worldcup : null,
      type === 'nine' ? rows.templates : null);
    let match = matchTitle(index, lang, query);
    if (!match && type === 'tier' && media.sourceId && media.sourceId === aliasSource) {
      const entry = index.byLanguage.get(lang) || index.byLanguage.get('en') || index.variants[0];
      if (entry) match = {label: entry.label, rank: 0};
    }
    if (!match && template) {
      // Reuse the source index, including on paginated template-only requests.
      const sourceIndex = titleIndex(record, 'select-round/' + record.id,
        code => titles.worldcupTitle(record, code), record.title, null, null);
      const hit = matchTitle(sourceIndex, lang, query);
      const aliases = type === 'nine' && nineAliases.get(record.id);
      const alias = aliases && Object.values(aliases).includes(query.compact);
      const entry = (hit || alias) && (index.byLanguage.get(lang) || index.byLanguage.get('en') || index.variants[0]);
      if (entry) match = {label: entry.label, rank: query.league && hit?.rank >= aliasRank ? aliasRank : 0};
    }
    if (!match && (type === 'worldcup' || template) && candidateIds.has(record.id)) {
      const entry = index.byLanguage.get(lang) || index.byLanguage.get('en') || index.variants[0];
      if (entry) match = {label: entry.label, rank: -1};
    }
    // Match on the complete translation, then use the directory caption for presets only.
    if (match && type === 'nine' && template) match.label = recommendationTitle(match.label, lang);
    if (match) {
      // Mixed boards may share a cover without sharing a template.
      const topic = type === 'tier' || (type === 'nine' && (template || record.source_worldcup_ids?.length === 1))
        ? media.sourceId : undefined;
      group.rows.push({href: '/' + lang + '/' + path, ...match, template, media, popularity, topic,
        secondary: query.league && match.rank < aliasRank});
    }
  }

  const templates = new Map(rows.templates.map(item => [item.id, item.top_nine_title_translations]));
  const sources = new Map();
  for (const cup of rows.worldcup) {
    const source = { ...cup, top_nine_title_translations: templates.get(cup.id) };
    sources.set(cup.id, source);
    add('worldcup', 'select-round/' + cup.id, cup, code => titles.worldcupTitle(cup, code), {sourceId:cup.id});
    if (primaryOnly) continue;
    if (cup.is_tier_preset) {
      add('tier', 'tier-list/create/' + cup.id, cup, code => titles.templateTitle(source, 'tier', code), {sourceId:cup.id}, {template:true});
    }
    const extra = !templates.has(cup.id) && extraNinePages.get(cup.id);
    if (templates.has(cup.id) || extra) {
      add('nine', 'mytop9/templates/' + cup.id, cup, code => extra?.[code] || titles.templateTitle(source, 'nine', code), {sourceId:cup.id}, {template:true});
    }
  }
  const linked = row => (Array.isArray(row.source_worldcup_ids) ? row.source_worldcup_ids : [])
    .map(id => sources.get(id)).filter(Boolean);
  for (const row of rows.quiz) {
    if (!quizLanguages(row).includes(lang)) continue;
    const cups = linked(row);
    const work = {...row, _titleSources: cups};
    add('quiz', 'quiz/' + row.id, row, code => titles.workTitle(work, code),
      {id: row.id, sourceId: cups[0]?.id}, {popularity: count(row.play_count)});
  }
  // Templates have no separate counter. Sum public work views per source,
  // including works whose creators chose a different title.
  for (const row of rows.tier) {
    const source = sources.get(row.source_worldcup_id || titles.translationMap(row.tier_labels)._sourceWorldcupId);
    const views = count(row.view_count);
    if (source) templateViews.tier.set(source.id, (templateViews.tier.get(source.id) || 0) + views);
    let resolve;
    add('tier', 'tier-list/' + row.id, row, code => {
      if (!resolve) resolve = tierTitleResolver(row, source ? [source] : []);
      return resolve(code);
    },
      {id: row.id, sourceId: source?.id}, {popularity: views});
  }
  for (const row of rows.nine) {
    const cups = linked(row);
    const views = count(row.view_count);
    for (const cup of new Set(cups)) {
      templateViews.nine.set(cup.id, (templateViews.nine.get(cup.id) || 0) + views);
    }
    let prefixes;
    add('nine', 'mytop9/' + row.id, row, code => localizedBoardTitle(row, cups, code, prefixes ||= new Map()),
      {id: row.id, sourceId: cups[0]?.id}, {popularity: views});
  }
  for (const mode of Object.keys(random[lang].modes)) {
    add('random', 'random-pick/' + mode, random.en.modes, code => random[code]?.modes?.[mode], {mode});
  }
  for (const [slug, topic] of Object.entries(randomTopics)) {
    add('random', 'random-pick/' + slug, topic, code => randomLabels[code]?.[topic.index], {mode:topic.mode}, {template:true});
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
    const alias = group.kind === 'nine' &&
      ['취향구절판', '이상형구절판', '최애구절판만들기'].includes(query.compact);
    const index = MODES.findIndex(mode => mode.kind === group.kind);
    if (total || alias || LANGUAGES.some(code => score(normalize(copy[code].titles[index]), query))) {
      result.push({...group, total});
    }
  }
  // Keep the shared mode order. rankPage ranks the hits within each mode.
  return result;
}

// Use the same permutation for the first page and every offset. Only the
// introduction is diversified. All displaced rows remain in ranked order.
function arrangePreview(group, offset) {
  const ordered = group.rows;
  const selected = new Set(), topics = new Map();
  for (const row of ordered) {
    if (row.secondary && !ordered[0].secondary) break;
    // A custom title can outrank its preset. Always keep the matching creation link accessible.
    if (!row.template && row.topic && topics.has(row.topic)) continue;
    if (row.topic) topics.set(row.topic, row.href);
    selected.add(row);
    if (selected.size === pageSize) break;
  }
  if (!offset && selected.size < Math.min(pageSize, ordered.length)) group.previewCount = selected.size;
  if (!topics.size) return;
  const rest = [];
  for (const row of ordered) {
    if (selected.has(row)) continue;
    rest.push(row);
    const leader = topics.get(row.topic);
    if (offset || !leader || row.template || (row.secondary && !ordered[0].secondary)) continue;
    // Only bounded, public text links. Images stay on the regular paginated path.
    const links = ((group.works ||= {})[leader] ||= []);
    if (links.length < pageSize) links.push({href: row.href, label: row.label});
  }
  group.rows = [...selected, ...rest];
}

async function rankPage(group, offset, loadPlayCounts) {
  let complete = true;
  if (group.total > 1 && (group.kind === 'worldcup' || group.kind === 'random')) {
    // Keep title matches usable if the optional play counter times out.
    const plays = await loadPlayCounts(group.kind).catch(() => { complete = false; return new Map(); });
    for (const row of group.rows) {
      row.popularity = count(plays.get(row.media.sourceId || row.media.mode));
    }
  }
  group.rows.sort((a, b) => rankTier(b.rank) - rankTier(a.rank) || Number(!!b.local) - Number(!!a.local) || b.popularity - a.popularity || b.rank - a.rank ||
    Number(b.template) - Number(a.template));
  if (group.kind === 'nine' || group.kind === 'tier' || group.rows.some(row => row.secondary)) {
    arrangePreview(group, offset);
  }
  group.rows = group.rows.slice(offset, offset + pageSize);
  return complete;
}

function createSearch(readPage, cache, previews, loadPlayCounts, lookupNames, makeCache, now = Date.now, {splitWorks = false} = {}) {
  // Public data only, per discovery client. Never persist raw search strings.
  const direct = (_, load) => load();
  const names = makeCache ? makeCache(now, 96, 20000) : direct;
  const results = makeCache ? makeCache(now, 64, 20000, value =>
    value.complete && value.groups.some(g => g.rows.length) &&
    Buffer.byteLength(JSON.stringify(value)) <= 65536) : direct;
  // Do not reuse a page after any source snapshot has changed.
  const versions = new WeakMap();
  let nextVersion = 0;
  function version(value) {
    if (!versions.has(value)) versions.set(value, ++nextVersion);
    return versions.get(value);
  }
  // Share only title metadata and counters across queries and languages.
  function catalogue(type) {
    return cache('home-search:' + type, async () => {
      // The two four-page tier ranges share one wall clock budget, including
      // connection setup. Early World Cup and quiz rows still stream first.
      const signal = AbortSignal.timeout(type === 'tier' && splitWorks ? 8500 : 6500);
      async function range(interval) {
        const rows = [];
        let after = null;
        for (;;) {
          const page = await readPage(type, fields[type], after, cataloguePageSize, signal, interval);
          rows.push(...page.rows);
          if (!page.next) return rows;
          if (after && page.next <= after) throw Error('INVALID_SEARCH_PAGE');
          after = page.next;
        }
      }
      // Independent, non-overlapping UUID ranges preserve the old cursor order
      // even when new work is published during a fetch. Cache only both halves.
      if (splitWorks && (type === 'tier' || type === 'nine')) {
        const parts = await Promise.all([range({max: middleId}), range({min: middleId})]);
        return parts.flat();
      }
      return range();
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
    const term = normalize(searchLabel(q, lang));
    const digest = createHash('sha256').update(term, 'utf16le').digest('hex');
    const searches = types.map(catalogue);
    if (lookupNames && ['', 'worldcup', 'tier', 'nine'].includes(kind) &&
        Array.from(term).length >= 2 && /[\p{L}\p{N}]/u.test(term)) {
      searches.push(names(digest, () => lookupNames(term)));
    }
    const progressive = !kind && req.headers?.accept === 'application/x-ndjson';
    const stages = progressive && req.headers['x-onepick-stages'] === '1';
    let streamed = false, ready = false, primary;
    const counts = new Map();
    function plays(type) {
      if (!counts.has(type)) counts.set(type, loadPlayCounts(type));
      return counts.get(type);
    }
    function sendTitles(groups, primaryOnly = false) {
      if (res.destroyed || !groups.some(group => group.rows.length)) return;
      const titles = groups.map(group => ({
        ...group, rows: group.rows.map(({href, label, template}) => ({href, label, template}))
      }));
      if (!streamed) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        searchTiming.report(res, false);
      }
      streamed = true;
      res.write(JSON.stringify({groups: titles, partial: false, pending: true, primaryOnly}) + '\n');
    }
    // A cold public works catalogue can take longer than World Cups and quizzes.
    // Reuse the same reads and ranking. Never send an incomplete tier/board ranking.
    if (stages) {
      const read = type => searches[types.indexOf(type)];
      primary = Promise.all([read('worldcup'), read('quiz'), searches[types.length]])
        .then(async ([worldcup, quiz, ids]) => {
          // Skip speculative ranking when all five catalogues hit memory.
          await Promise.resolve();
          if (ready || res.destroyed) return;
          const first = searchTitles({worldcup, quiz, tier: [], nine: [], templates: []},
            lang, term, '', ids || new Set(), true);
          await Promise.all(first.map(group => rankPage(group, 0, plays)));
          sendTitles(first, true);
        }).catch(() => { /* The authoritative response below reports any missing source. */ });
    }
    const responses = await Promise.allSettled(searches);
    ready = true;
    // If early ranking has started, let it flush before indexing the larger
    // catalogues. Both paths await the same play-count promise.
    if (primary) await primary;
    const rows = {worldcup: [], quiz: [], tier: [], nine: [], templates: []};
    types.forEach((type, i) => { rows[type] = responses[i].value || []; });
    const partial = responses.some(item => item.status === 'rejected');
    const build = async () => {
      const groups = searchTitles(rows, lang, term, kind, responses[types.length]?.value || new Set());
      const ranked = await Promise.all(groups.map(group => rankPage(group, Number(offset), plays)));
      for (const group of groups) {
        if (group.works) group.worksLabel = discoveryCopy[lang][group.kind + 'Works'];
      }
      if (progressive && !partial) sendTitles(groups);
      const media = await previews(groups);
      for (const group of groups) {
        group.rows = group.rows.map(({href, label, template, media: ref}) => ({
          href, label, template, ...media(group.kind, ref)
        }));
      }
      return {groups, complete: ranked.every(Boolean) && media.complete !== false};
    };
    let page;
    try {
      page = partial ? await build() : await results(
        JSON.stringify([lang, kind, offset, digest, ...responses.map(r => version(r.value))]), build);
    } catch (error) {
      if (!streamed) throw error;
      return res.end(); // The client keeps the ranked links and offers a retry.
    }
    if (progressive) {
      const result = {groups: page.groups, partial, complete: !partial && page.complete};
      if (!streamed) searchTiming.report(res, result.complete);
      return streamed ? res.end(JSON.stringify(result) + '\n') : res.json(result);
    }
    searchTiming.report(res, !partial && page.complete);
    return res.json({groups: page.groups, partial});
  };
}

module.exports = { createSearch };
