const {showCup, showWork} = require('./homeExposure');
const { inlineQuizThumbnail } = require('../utils/inlineQuizThumbnail.js');
const {homeSuggestions} = require('./homeSearchTerms');
// Public home cards and bounded pages, shared by the server and the anonymous browser reader.
const SEARCH_COPY = require('./homeSearchCopy.json');
const SITE_HOME_COPY = require('./siteHomeCopy.json');
const PATHS = require('./sitePaths.js');
const modeConfig = require('./platformModes.js');
const tierPreview = require('./tierCardPreview.js');
const tierTitles = require('./tierCardTitles.js');
const worldcupContent = require('./worldcupCardContent.js');
const quizCopy = require('./quizCardCopy.json');
const collageLayout = require('../components/topNine/collageLayoutCore.js');
const languageCopy = require('../components/communityUiCopy.json');
const {quickRound} = require('../utils/homeRound');
const launch = require('./homeLaunch');
const createdDate = require('../components/platformCreatedDate.json');
const sharedCards = require('../utils/sharedWorldcupCards.js');
const { localizedBoardTitle } = require('../components/topNine/localizedBoardTitleCore.js');
const randomCopy = require('../components/randomPick/randomPickCopy.json');
const { COPY, VERSION, LIMIT, empty, featuredTemplates } = modeConfig;
const LANGUAGES = require('../utils/siteLanguages.json');
const RANDOM_MODES = ['wheel','lotto','pinball','ladder','boxes','cards','order','dice','teams'];
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const media = value => typeof value === 'string' && /^https?:\/\//i.test(value) ? value : '';
const map = value => { if (typeof value === 'string') { try { return JSON.parse(value) || {}; } catch { return {}; } } return value || {}; };
const contentTitle = require('../utils/contentTitle.js');
const { quizLanguages, filterPlayable } = require('./quizLanguages.js');
const hrefs = modeConfig.hrefs;
function optionsFor(options = {}) {
  const kind = options.kind || '', offset = Number(options.offset || 0), limit = Number(options.limit || LIMIT);
  if (kind && !modeConfig.MODES.some(mode => mode.kind === kind)) throw Error('UNSUPPORTED_HOME_KIND');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000 || !Number.isSafeInteger(limit) || limit < 1 || limit > 40) throw Error('INVALID_HOME_PAGE');
  return { kind, offset, limit };
}
function homeTierTitle(row, sources, lang) {
  // These are game/topic captions on the home, so use the administrator's configured preset title.
  // Stored result titles and authored translations are left untouched on result pages.
  const meta = map(row.tier_labels), source = sources.find(item => String(item.id) === String(row.source_worldcup_id || meta._sourceWorldcupId));
  const configured = map(source?.tier_preset_title_translations);
  return String(configured[lang] || '').trim() || tierTitles.localizedTierCardTitle(row, sources, lang);
}
async function loadRaw(client, page, quizLang) {
  const { offset, limit } = page;
  const active = kind => !page.kind || page.kind === kind;
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 6000);
  const read = async query => {
    try { if (query.abortSignal) query = query.abortSignal(controller.signal); const { data, error } = await query; return { rows: !error && Array.isArray(data) ? data : [], error: Boolean(error) }; }
    catch { return { rows: [], error: true }; }
  };
  const skip = () => Promise.resolve({ rows: [], error: false });
  const popular = (table, fields, key, filter) => {
    let query = client.from(table).select(fields); if (filter) query = filter(query);
    return read(query.order(key, { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).order('id').range(offset, offset + limit + 2));
  };
  try {
    const [counts, tier, quiz, nine, random] = await Promise.all([
      active('worldcup') ? read(client.rpc('get_worldcup_play_counts').order('play_count', { ascending: false }).order('cup_id').range(offset, offset + limit + 2)) : skip(),
      active('tier') ? popular('tier_list_home_cards', 'id,title,title_translations,tier_labels,source_worldcup_id,thumbnail_url,view_count,created_at,candidates,tiers,tier_preview_counts', 'view_count') : skip(),
      active('quiz') ? popular('quizzes', 'id,title,title_translations,original_language,content_languages,source_worldcup_ids,thumbnail_url,question_count,play_count,created_at', 'play_count', query => {
        const published = query.is('deleted_at', null).eq('is_published', true);
        return quizLang ? filterPlayable(published, quizLang) : published;
      }) : skip(),
      active('nine') ? popular('top_nine_public_boards', 'id,title,slots,source_worldcup_ids,view_count,created_at,title_is_custom', 'view_count') : skip(),
      active('random') ? read(client.from('random_pick_play_counts').select('mode,play_count')) : skip(),
    ]);
    if (tier.error && !controller.signal.aborted) {
      const fallback = await popular('tier_lists', 'id,title,title_translations,original_language,tier_labels,source_worldcup_id,thumbnail_url,view_count,created_at,candidates,tiers', 'view_count', query => query.is('deleted_at', null));
      tier.rows = fallback.rows; tier.error = fallback.error;
    }
    const tierRows = tier.rows, nineRows = nine.rows;
    const originalIds = tierRows.filter(row => !map(row.tier_labels)._originalLanguage).map(row => row.id).filter(id => uuid.test(String(id)));
    const boardIds = [...new Set(nineRows.flatMap(row => row.source_worldcup_ids || []).filter(id => uuid.test(String(id))))];
    const sourceIds = Array.from(new Set([
      ...tierRows.map(row => row.source_worldcup_id || map(row.tier_labels)._sourceWorldcupId),
      ...boardIds,
      ...quiz.rows.flatMap(row => row.source_worldcup_ids || []),
    ])).filter(id => uuid.test(String(id)));
    const worldcupIds = counts.rows.map(row => String(row.cup_id)).filter(id => uuid.test(id));
    const [cups, sources, settings, originals, previews] = await Promise.all([
      worldcupIds.length ? read(client.from('platform_worldcup_cards').select('id,title,title_translations,original_language,description,description_translations,category,created_at,candidate_count,data').in('id', worldcupIds)) : skip(),
      sourceIds.length ? read(client.from('worldcups').select('id,title,title_translations,original_language,is_tier_preset,tier_preset_title_translations').is('deleted_at', null).in('id', sourceIds)) : skip(),
      boardIds.length ? read(client.from('top_nine_templates').select('source_worldcup_id,title_translations,enabled').in('source_worldcup_id', boardIds)) : skip(),
      originalIds.length ? read(client.from('tier_lists').select('id,original_language').is('deleted_at', null).in('id', originalIds)) : skip(),
      sharedCards.loadCards(client, worldcupIds),
    ]);
    // The view returns at most 12 names and two fallback images, in pool order.
    cups.rows = cups.rows.map(cup => {
      const pool = Array.isArray(cup.data) ? cup.data : [];
      return Object.assign({}, cup, {candidateCount: cup.candidate_count ?? pool.length, data: pool.slice(0, 12)});
    });
    const originalById = new Map(originals.rows.map(row => [String(row.id), row.original_language]));
    const byId = new Map(cups.rows.map(row => [String(row.id), row]));
    const byPreview = new Map(previews.map(row => [String(row.cup_id), row.images]));
    const featured = new Set(settings.rows.filter(row => row.enabled).map(row => row.source_worldcup_id));
    const titleSources = sources.rows.map(row => Object.assign({}, row, { featured: featured.has(row.id), top_nine_title_translations: settings.rows.find(setting => String(setting.source_worldcup_id) === String(row.id))?.title_translations }));
    const sourcesById = new Map(titleSources.map(source => [source.id, source]));
    quiz.rows = quiz.rows.map(row => Object.assign({}, row, {
      _titleSources: (row.source_worldcup_ids || []).map(id => sourcesById.get(id)).filter(Boolean)
    }));
    return { counts, tier, quiz, nine, random, tierRows, nineRows, originalById, byId, byPreview, titleSources,
      partial: [counts, tier, quiz, nine, random, cups, sources, settings, originals].some(result => result.error),
      cupsError: cups.error };
  } finally { clearTimeout(timer); }
}
async function localize(client, raw, lang, page) {
    // Share the popular first page across languages. If a hidden quiz would
    // leave a gap, page through the filtered set so later offsets stay valid.
    const playable = raw.quiz.rows.filter(row => quizLanguages(row).includes(lang));
    if (playable.length !== raw.quiz.rows.length) {
      const filtered = raw.quiz.rows.length > page.limit
        ? (await loadRaw(client, Object.assign({}, page, {kind: 'quiz'}), lang)).quiz
        : Object.assign({}, raw.quiz, {rows: playable});
      raw = Object.assign({}, raw, {quiz: filtered});
    }
    const { offset, limit } = page;
    const active = kind => !page.kind || page.kind === kind;
    const { counts, tier, quiz, nine, random, tierRows, nineRows, originalById, byId, byPreview, titleSources, cupsError } = raw;
    const countsByMode = new Map(random.rows.map(row => [row.mode, Number(row.play_count) || 0]));
    const randomModes = RANDOM_MODES.slice().sort((a, b) => (countsByMode.get(b) || 0) - (countsByMode.get(a) || 0) || RANDOM_MODES.indexOf(a) - RANDOM_MODES.indexOf(b));
    const sources = new Map(titleSources.map(source => [source.id, source]));
    const templates = new Map(titleSources.filter(row => row.featured).map(row => [row.id, {
      href: '/' + lang + '/mytop9/templates/' + row.id, label: contentTitle.templateTitle(row, 'nine', lang)
    }]));
    const tierTemplates = new Map(titleSources.filter(row => row.is_tier_preset === true).map(row => [row.id, {
      href: '/' + lang + '/tier-list/create/' + row.id, label: contentTitle.templateTitle(row, 'tier', lang)
    }]));
    // Consume only through the last displayed item. Filtering first must not
    // skip a playable card on the next page or show it a second time.
    const consumed = {};
    function pick(kind, candidates, eligible) {
      const cards = [];
      consumed[kind] = 0;
      for (const item of candidates) {
        consumed[kind]++;
        if (eligible(item)) cards.push(item);
        if (cards.length === limit) break;
      }
      return cards;
    }
    const rows = {
      worldcup: pick('worldcup', counts.rows, row => {
        const cup = byId.get(String(row.cup_id));
        return cup && showCup(cup);
      }).map(row => {
        const cup = byId.get(String(row.cup_id)), candidates = Array.isArray(cup.data) ? cup.data : [];
        return { href: `/${lang}/select-round/${cup.id}`, label: contentTitle.worldcupTitle(cup, lang), plays: Number(row.play_count) || 0,
          description: worldcupContent.candidateLine(cup, [], lang), candidateCount: cup.candidateCount, date: cup.created_at || '', accent: worldcupContent.accent(cup.category),
          images: byPreview.get(String(cup.id)) || candidates.slice(0, 2).map(candidate => media(candidate.image || candidate.image_url)).filter(Boolean) };
      }),
      tier: pick('tier', tierRows, row => showWork(row, [row.source_worldcup_id || map(row.tier_labels)._sourceWorldcupId], sources)).map(row => {
        const item = Object.assign({}, row, { original_language: originalById.get(String(row.id)) || row.original_language });
        return { template: tierTemplates.get(row.source_worldcup_id || map(row.tier_labels)._sourceWorldcupId), href: `/${lang}/tier-list/${row.id}`, label: homeTierTitle(item, titleSources, lang), image: media(row.thumbnail_url), tierPreview: tierPreview.snapshot(row) };
      }),
      quiz: pick('quiz', quiz.rows, row => showWork(row, row.source_worldcup_ids || [], sources)).map(row => ({ href: `/${lang}/quiz/${row.id}`, label: contentTitle.workTitle(row, lang), image: media(row.thumbnail_url) || inlineQuizThumbnail(row.thumbnail_url), questionCount: Number(row.question_count) || 0, plays: Number(row.play_count) || 0 })),
      nine: pick('nine', nineRows, row => showWork(row, row.source_worldcup_ids || [], sources)).map(row => ({ template: (row.source_worldcup_ids || []).map(id => templates.get(id)).find(Boolean), href: `/${lang}/mytop9/${row.id}`, label: localizedBoardTitle(row, titleSources, lang), slots: (Array.isArray(row.slots) ? row.slots : []).slice(0, 9).map(slot => slot?.id === 'tn-empty-cell' || !media(slot?.src) ? null : { src: media(slot.src), zoom: slot.zoom, x: slot.x, y: slot.y }) })),
      random: active('random') ? randomModes.slice(offset, offset + limit).map(mode => ({ href: `/${lang}/random-pick/${mode}`, label: (randomCopy[lang] || randomCopy.en).modes[mode], mode })) : [],
    };
    const errors = { worldcup: counts.error || cupsError, tier: tier.error, quiz: quiz.error, nine: nine.error, random: random.error };
    const sizes = { worldcup: counts.rows.length, tier: tier.rows.length, quiz: quiz.rows.length, nine: nine.rows.length };
    return { version: VERSION, lang, groups: hrefs(lang).map((href, index) => {
      const kind = modeConfig.MODES[index].kind;
      const seen = consumed[kind] ?? rows[kind].length;
      const more = kind === 'random' ? offset + limit < RANDOM_MODES.length
        : sizes[kind] > seen || sizes[kind] === limit + 3;
      return { kind, href, rows: rows[kind], unavailable: Boolean(errors[kind]),
        hasMore: active(kind) && more, nextOffset: offset + seen };
    }) };
}
async function load(client, language, options = {}) {
  const page = optionsFor(options);
  const lang = PATHS.language(language);
  return localize(client, await loadRaw(client, page, page.offset ? lang : undefined), lang, page);
}
function makeLoader(client) {
  // Only paginated quiz queries depend on language. Keep a
  // small number of raw pages per client. Reuse each localized snapshot until
  // the underlying page expires; a refresh automatically gets a new snapshot.
  const firstPage = new Map(), morePages = new Map(), pending = new Map();
  const localized = new WeakMap();
  function localizedPage(raw, lang, page) {
    let variants = localized.get(raw);
    if (!variants) { variants = new Map(); localized.set(raw, variants); }
    if (!variants.has(lang)) {
      const result = localize(client, raw, lang, page);
      variants.set(lang, result);
      result.then(data => {
        if (data.groups.some(group => group.unavailable)) variants.delete(lang);
      }, () => variants.delete(lang));
    }
    return variants.get(lang);
  }
  return async (language, options = {}) => {
    const lang = PATHS.language(language), page = optionsFor(options);
    const quizLang = page.offset && (!page.kind || page.kind === 'quiz') ? lang : undefined;
    const key = JSON.stringify([page.kind, page.offset, page.limit, quizLang]);
    const cache = !page.kind && !page.offset && page.limit === LIMIT ? firstPage : morePages;
    if (options.refresh) cache.delete(key);
    const cached = cache.get(key);
    if (cached && cached.until > Date.now()) return localizedPage(cached.value, lang, page);
    let promise = pending.get(key);
    if (!promise) {
      promise = loadRaw(client, page, quizLang).then(value => {
        cache.delete(key); cache.set(key, { until: Date.now() + (value.partial ? 5000 : 60000), value });
        while (cache.size > 8) cache.delete(cache.keys().next().value);
        return value;
      }).finally(() => pending.delete(key));
      pending.set(key, promise);
    }
    return localizedPage(await promise, lang, page);
  };
}
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function render(data, lang, css = '') {
  const copy = COPY[lang] || COPY.en, groups = data?.groups || empty(lang).groups, meta = worldcupContent.COPY[lang] || worldcupContent.COPY.en, quiz = quizCopy[lang] || quizCopy.en;
  const number = new Intl.NumberFormat(lang);
  const image = (url, name = '', quizCard = false, priority = false) => {
    if (!media(url) && !(quizCard && inlineQuizThumbnail(url))) return '';
    const loading = priority ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
    return '<img src="'+escape(url)+'" alt="'+escape(name)+'" '+loading+'>';
  };
  const card = (row, index, position) => {
    const kind = modeConfig.MODES[index].kind;
    if (kind === 'quiz') return '<a class="quiz-category-card platform-card platform-card--quiz" href="'+escape(row.href)+'" rel="nosublink"><div class="quiz-category-image">'+(image(row.image, row.label, true)||'❓')+'</div><div class="quiz-category-card-body"><h3>'+escape(row.label)+'</h3><p>'+escape(row.questionCount)+' '+escape(quiz.questions)+' · '+escape(row.plays)+' '+escape(quiz.plays)+'</p><span class="quiz-category-play">'+escape(quiz.playNow)+' →</span></div></a>';
    const quick = kind === 'worldcup' && quickRound(row,lang);
    const priority = kind === 'worldcup' && position === 0;
    const preview = row.tierPreview ? tierPreview.render(row.tierPreview, {coverOnly: true}) : row.images?.length ? '<div class="platform-duel'+(row.images.length===1?' platform-single':'')+'">'+row.images.map(url => '<div class="platform-contender">'+image(url, '', false, priority)+'</div>').join('')+(row.images.length>1?'<img class="platform-vs" src="/ui/vs-badge-v78.webp" alt="">':'')+'</div>' : row.slots ? '<div class="platform-collage" dir="ltr">'+row.slots.map((slot,i)=>{const style=collageLayout.layouts[i].style;return '<div class="platform-collage-cell" style="left:'+style.left+';top:'+style.top+';width:'+style.width+';height:'+style.height+';clip-path:'+style.clipPath+'">'+(i === 4 ? image(slot?.src) : '')+'</div>';}).join('')+'<svg viewBox="0 0 100 100" aria-hidden="true"><path d="'+collageLayout.boundaryPath+'" vector-effect="non-scaling-stroke"/></svg></div>' : image(row.image)||'<span class="platform-placeholder" aria-hidden="true">'+modeConfig.MODES[index].icon+'</span>';
    const content = '<div class="platform-card-media">'+preview+'</div><strong><span>'+escape(row.label)+'</span></strong>';
    if (kind === 'worldcup') return '<article class="platform-card platform-card--worldcup" style="--card-accent:'+escape(row.accent||'#F97316')+'"><a class="platform-card-link" href="'+escape(row.href)+'" rel="nosublink">'+content+'<p class="platform-card-candidates"><span>'+escape(row.description)+'</span></p><div class="platform-card-meta"><span>👤 '+escape(meta.candidates)+' <strong>'+escape(number.format(row.candidateCount || 0))+'</strong></span><span>▶ '+escape(meta.plays)+' <strong>'+escape(number.format(row.plays || 0))+'</strong></span><span>🕒 '+escape(createdDate[lang] || createdDate.en)+' <strong>'+escape(worldcupContent.formatDate(row.date))+'</strong></span></div></a><a class="platform-card-start" href="'+escape(quick?.href || row.href)+'" rel="'+(quick?'nofollow nosublink':'nosublink')+'">'+escape(quick?.start || copy.start)+'</a>'+
      (quick ? '<a class="platform-round-choice" href="'+escape(row.href)+'" rel="nosublink">'+escape(quick.choose)+'</a>' : '')+'</article>';
    return '<a class="platform-card platform-card--'+kind+'" href="'+escape(row.href)+'" rel="nosublink">'+content+'</a>';
  };
  const extra = group => {
    const links = modeConfig.extraLinks(group, lang, data);
    if (!links.length) return '';
    return '<div class="platform-extra"><strong>'+escape(modeConfig.pickHeadings[lang])+'</strong>'+
      links.map(row=>'<a rel="nosublink" href="'+escape(row.href)+'"><bdi>'+escape(row.label)+'</bdi></a>').join('')+'</div>';
  };
  const templateLinks = group => {
    const {heading, links, preview} = modeConfig.homeLinks(group, lang, data?.recentGames, data?.ninePicks);
    if (!links.length) return '';
    if (preview) return '<div class="platform-nine-picks"><h3>'+escape(heading)+'</h3><div>'+
      links.map(row=>'<a rel="nosublink" href="'+escape(row.href)+'" title="'+escape(row.label)+'">'+
        (image(row.image)||'<span aria-hidden="true">▦</span>')+'<bdi>'+escape(row.label)+'</bdi></a>').join('')+'</div></div>';
    return '<div class="platform-templates"><strong>' + escape(heading) + '</strong>' +
      links.map(row => '<a rel="nosublink" href="' + escape(row.href) + '">' + escape(row.label) + '</a>').join('') + '</div>';
  };
  const icon = kind => '<svg class="mode-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+launch.paths[kind]+'"/></svg>';
  const modeIcon = index => icon(modeConfig.MODES[index].kind);
  const cards = launch.launchCards(data,lang);
  const featured = cards.length < 2 ? '' : '<section class="launch" aria-labelledby="launch-title"><h2 id="launch-title">'+
    escape(launch.actions[lang][0])+'</h2><div class="launch-grid">'+cards.map(card =>
      '<a class="launch-card platform-mode-'+card.kind+'" href="'+escape(card.href)+'" rel="'+(card.quick?'nofollow ':'')+'nosublink">'+
      '<div class="launch-art" dir="ltr">'+card.images.map(src=>'<div>'+image(src,'',false,!!card.quick)+'</div>').join('')+
      (card.quick && card.images.length===2?'<span aria-hidden="true">VS</span>':'')+'</div>'+
      '<div class="launch-body"><span class="launch-kind">'+icon(card.kind)+escape(card.title)+'</span>'+
      '<strong title="'+escape(card.label)+'"><bdi>'+escape(card.label)+'</bdi></strong><span class="launch-action">'+
      escape(card.action)+'<span aria-hidden="true">'+(lang==='ar'?'←':'→')+'</span></span></div></a>').join('')+'</div></section>';
  const searchCopy = SEARCH_COPY[lang] || SEARCH_COPY.en;
  const hint = escape(searchCopy.placeholder);
  const search = '<form class="home-search" role="search" method="get"><input type="search" name="q" maxlength="100" enterkeyhint="search" placeholder="'+hint+'" aria-label="'+hint+'"><button type="submit">'+escape(searchCopy.submit)+'</button></form>';
  const suggestions = homeSuggestions(lang, data?.popularSearches);
  const terms = '<form class="home-search-terms home-two-rows" data-expanded="false" data-ranked="' + suggestions.ranked + '" method="get"><strong>' + escape(suggestions.label) + '</strong>' +
    '<div>' + suggestions.terms.map(({word, marker, title}) =>
      '<button type="submit" name="q" title="' + escape(title) + '" aria-label="' + escape(title) +
      '" data-marker="' + escape(marker) + '" value="' + escape(word) + '"><bdi>' + escape(word) + '</bdi></button>'
    ).join('') + '</div>' + (suggestions.terms.length > 6 ?
      '<span class="home-terms-toggle" aria-hidden="true">' + escape(searchCopy.more) + '</span>' : '') + '</form>';
  const languageLabel = escape((languageCopy[lang] || languageCopy.en).language);
  // Keep all locale links usable beside search before the native picker mounts.
  const currentLanguage = LANGUAGES.find(([code]) => code === lang)?.[1] || lang;
  const locales = '<details class="platform-locales"><summary>🌐 '+languageLabel+' <bdi>'+escape(currentLanguage)+'</bdi></summary><nav aria-label="'+languageLabel+'">'+
    LANGUAGES.map(([code,label]) => '<a lang="'+code+'" hreflang="'+code+'" dir="auto" href="'+PATHS.siteHome(code)+'"'+
      (code===lang?' aria-current="page"':'')+'>'+escape(label)+'</a>').join('')+'</nav></details>';
  const searchRow = '<div class="home-search-language-row">'+search+locales+'</div>';
  const brand = '<header class="onepick-header onepick-header--platform"><div class="onepick-header-main">'+
    '<h1 class="onepick-header-brand-area"><a class="onepick-header-brand" href="'+PATHS.siteHome(lang)+'" aria-label="'+(lang==='ko'?'원픽게임(OnePickGame)':'One Pick Game')+'">'+
    '<span class="onepick-logo-frame"><img src="/ui/onepick-logo-v78.webp" alt="'+(lang==='ko'?'원픽게임':'')+'" width="40" height="40"></span><span class="onepick-wordmark">One <b>Pick</b> Game</span></a></h1>'+
    searchRow+'</div></header>';
  return '<div id="seo-content"><style>'+css+'</style>'+brand+'<main class="platform-home" lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'"><header class="platform-hero"><div class="platform-controls">' +'<nav class="platform-modes" aria-label="'+escape(copy.titles.join(', '))+'">'+groups.map((group,index)=>'<a href="'+escape(group.href)+'" class="platform-mode platform-mode-'+group.kind+'" aria-label="'+escape(copy.titles[index])+'" data-short="'+escape(launch.compact[lang][index])+'"><span aria-hidden="true">'+modeIcon(index,56)+'</span><strong>'+escape(copy.titles[index])+'</strong></a>').join('')+'</nav>'+terms+'</div></header>'+featured+groups.map((group,index)=>'<section class="platform-section platform-section-'+group.kind+'"><div class="platform-section-heading"><h2><a class="platform-section-main-link" href="'+escape(group.href)+'"><span aria-hidden="true">'+modeIcon(index,32)+' </span>'+escape(copy.titles[index])+'</a></h2><a href="'+escape(group.href)+'">'+escape(copy.all)+' →</a></div><p class="platform-section-intro">'+copy.descriptionLines[index].map(line=>'<span>'+escape(line)+'</span>').join(' ')+'</p>'+(group.kind==='worldcup'?'':templateLinks(group))+'<div class="platform-cards">'+(group.rows.length?group.rows.map((row,position)=>card(row,index,position)).join(''):'<p>'+escape(group.unavailable?copy.failed:copy.empty)+'</p>')+ '</div>'+(group.kind==='worldcup'?templateLinks(group):'')+extra(group)+'</section>').join('')+'<p class="platform-home-heading">'+escape((SITE_HOME_COPY[lang] || SITE_HOME_COPY.en).heading)+'</p></main></div>';
}
module.exports = { featuredTemplates, load, makeLoader, render, COPY, hrefs, empty, homeTierTitle, optionsFor, VERSION, MODES: modeConfig.MODES, LIMIT, LANGUAGES };
