const {showWork} = require('./src/seo/homeExposure');
const { readCollection } = require('./src/utils/quizCollectionRows.js');
const topics = require('./src/seo/quizTopics.json');
function topicLinks(lang) {
  return '<nav>' + Object.entries(topics[lang].types).map(([key, item]) =>
    '<a href="/' + lang + '/quiz/topic/' + key + '">' + esc(item.name) + '</a>').join(' · ') + '</nav>';
}

const renderGameGuide = require('./src/seo/renderGameGuide.cjs');
const { filterPlayable } = require('./src/seo/quizLanguages.js');
const { DEFAULT_LANGUAGE, defaultAlternateLanguage } = require('./src/seo/sitePaths.js');
const contentTitle = require('./src/utils/contentTitle.js');
const discoverySeo = require('./content-discovery.cjs');
const { getListSeo } = require("./src/seo/listSeo.js");
const {QUIZ_HOME_CATEGORIES} = require('./src/utils/contentCategories.js');

// Public metadata and question image URLs only; never select answers or participant records.

const { COPY, LANGS, UUID, DEFAULT_QUIZ_LANGUAGE, getQuizSeo, quizLanguages, localized, socialImage } = require('./src/seo/quizSeo.cjs');

const { loadSeoTemplate } = require('./seo-template.cjs');
const publicOrigin = new URL(require('./src/utils/publicSupabaseConfig').url).origin;

const fields = 'id,title,title_translations,description,description_translations,original_language,content_languages,thumbnail_url,question_count,category,source_worldcup_ids';

const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
const PUBLIC_CACHE = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600';

function renderHtml(template, seo, body, indexable = true) {
  // Match quoted and minified attributes; retain verification/AdSense/asset tags.
  let html = template.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*(?:name|property)\s*=\s*(?:["'](?:description|robots|og:[^"']*|twitter:[^"']*)["']|(?:description|robots|og:[^\s>]+|twitter:[^\s>]+)(?=[\s/>]))[^>]*>/gi, '')
    .replace(/<link\b[^>]*rel\s*=\s*(?:["'](?:canonical|alternate)["']|(?:canonical|alternate)(?=[\s/>]))[^>]*>/gi, '')
    .replace(/<html\b[^>]*>/i, '<html lang="' + seo.lang + '" dir="' + (seo.lang === 'ar' ? 'rtl' : 'ltr') + '">');
  const meta = (attribute, key, value) => '<meta data-rh="true" ' + attribute + '="' + key + '" content="' + esc(value) + '">';
  const jsonLd = { '@context': 'https://schema.org', '@type': seo.slug === 'quiz' || seo.slug.startsWith('quiz/topic/') ? 'CollectionPage' : 'WebPage', name: seo.title, description: seo.description, url: seo.canonical, inLanguage: seo.lang, primaryImageOfPage: { '@type': 'ImageObject', url: seo.image }, isPartOf: { '@type': 'WebSite', name: 'OnePickGame', url: new URL(seo.canonical).origin } };
  if (seo.items) jsonLd.mainEntity = { '@type': 'ItemList', itemListElement: seo.items.map((q, index) => ({ '@type': 'ListItem', position: index + 1, name: contentTitle.workTitle(q, seo.lang), url: new URL('/' + seo.lang + '/quiz/' + encodeURIComponent(q.id), seo.canonical).href })) };
  const defaultLanguage = defaultAlternateLanguage(seo.languages);
  const head = [
    '<title data-rh="true">' + esc(seo.title) + '</title>',
    meta('name', 'description', seo.description),
    meta('name', 'robots', indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow'),
    '<link data-rh="true" rel="canonical" href="' + esc(seo.canonical) + '">',
    ...(indexable ? seo.languages.map(l => '<link data-rh="true" rel="alternate" hreflang="' + l + '" href="' + esc(new URL('/' + l + '/' + seo.slug, seo.canonical).href) + '">') : []),
    ...(indexable && defaultLanguage ? ['<link data-rh="true" rel="alternate" hreflang="x-default" href="' + esc(new URL('/' + defaultLanguage + '/' + seo.slug, seo.canonical).href) + '">'] : []),
    ...Object.entries({ title: seo.title, description: seo.description, url: seo.canonical, type: 'website', site_name: 'OnePickGame', locale: seo.locale, image: seo.image, 'image:alt': seo.name }).map(([k, v]) => meta('property', 'og:' + k, v)),
    ...Object.entries({ card: 'summary_large_image', title: seo.title, description: seo.description, image: seo.image, 'image:alt': seo.name }).map(([k, v]) => meta('name', 'twitter:' + k, v)),
    '<script data-rh="true" type="application/ld+json">' + safeJson(jsonLd) + '</script>',
  ].join('\n');
  const rootPattern = /<div\s+id=["']?root["']?\s*>\s*<div\s+class=["']?loading-screen["']?\s*>\s*Loading\.\.\.\s*<\/div>\s*<\/div>/i;
  const emptyRootPattern = /<div\s+id=["']?root["']?\s*>\s*<\/div>/i;
  const bootHead = `<style>
.quiz-boot-spinner{display:none}
html.quiz-booting .quiz-seo-content{display:none}
html.quiz-booting .quiz-boot-spinner{display:flex;align-items:center;justify-content:center;min-height:65vh;background:#fff}
.quiz-boot-spinner span{width:42px;height:42px;border:4px solid #f3d7d7;border-top-color:#e53935;border-radius:50%;animation:quiz-boot-spin .8s linear infinite}
@keyframes quiz-boot-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.quiz-boot-spinner span{animation:none}}
</style><script>document.documentElement.classList.add('quiz-booting');setTimeout(function(){document.documentElement.classList.remove('quiz-booting')},8000);</script>`;
  const root = () => '<div id="root"><div class="quiz-seo-content">' + body + '</div><div class="quiz-boot-spinner" role="status" aria-label="Loading" lang="en"><span aria-hidden="true"></span></div></div>';
  if (rootPattern.test(html)) html = html.replace(rootPattern, root);
  else if (emptyRootPattern.test(html)) html = html.replace(emptyRootPattern, root);
  else throw new Error('Unexpected SPA root; refusing to serve another page as quiz HTML');
  return html.replace(/<\/head>/i, () => head + bootHead + '\n</head>');
}

module.exports = function installQuizSeo(app, db, origin, options = {}) {

  const { concurrentDetailRead } = require('./public-page-guard.cjs');
  const readQuizDetail = concurrentDetailRead();
  const readQuizPreview = concurrentDetailRead();

  // Prompts are only used to recognize saved lists of question text.
  // An empty description needs just the image and format of each question.
  async function loadQuizPreview(id, withPrompts) {
    const { data, error } = await db.from('quiz_questions')
      .select('image_url,' + (withPrompts ? 'question_text,question_translations,' : '') +
        'question_type,ox_mode:answer_match_options->ox->>mode')
      .eq('quiz_id', id).order('sort_order', { ascending: true }).limit(20);
    if (error) throw error;

    const rows = data ? [...data] : [];
    if (rows.length) {
      // Sound can occur after the first 20 questions. Never fetch audio bytes.
      try {
        const { data: clips } = await db.from('quiz_questions').select('sort_order')
          .eq('quiz_id', id).not('audio_url', 'is', null).neq('audio_url', '').limit(1);
        if (clips?.length) rows[0] = { ...rows[0], has_audio: true };
      } catch (error) {
        console.warn('Quiz SEO audio check failed:', error.message);
      }
    }
    return { data: { seo_questions: rows } };
  }

  const listCache = discoverySeo.makeCache(Date.now, 32, 60000, rows => rows.length > 0, 300000);
  const templateLoader = options.loadTemplate || (() => loadSeoTemplate(origin));

  const sitemapCache = discoverySeo.makeCache(Date.now, 1, 60000);
  async function buildQuizMap() {
    const urls = new Map(LANGS.map(l => [origin + '/' + l + '/quiz', '']));
    for (const l of LANGS) for (const key of Object.keys(topics[l].types)) {
      urls.set(origin + '/' + l + '/quiz/topic/' + key, '');
    }
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from('quizzes')
        .select('id,original_language,content_languages,updated_at,created_at')
        .is('deleted_at', null).eq('is_published', true)
        .order('id').range(from, from + 999);
      if (error || !Array.isArray(data)) throw error || Error('Invalid quiz sitemap rows');
      for (const q of data) if (UUID.test(q.id)) {
        const time = [q.updated_at, q.created_at].map(value => Date.parse(value || ''))
          .find(value => Number.isFinite(value) && value <= Date.now());
        const lastmod = time === undefined ? '' : '<lastmod>' + new Date(time).toISOString() + '</lastmod>';
        for (const l of quizLanguages(q)) urls.set(origin + '/' + l + '/quiz/' + q.id, lastmod);
      }
      if (urls.size > 50000) throw new Error('Quiz sitemap exceeds 50000 URLs; split before publishing');
      if (data.length < 1000) break;
    }
    return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      [...urls].map(([url,date]) => '<url><loc>' + esc(url) + '</loc>' + date + '</url>').join('') + '</urlset>';
  }
  async function sitemap(req, res) {
    try {
      const xml = await sitemapCache('published', buildQuizMap);
      res.set('Cache-Control', PUBLIC_CACHE).type('application/xml').send(xml);

    } catch (error) {

      console.error('Quiz sitemap failed:', error.message);

      res.set('Cache-Control', 'no-store').status(503).send('Quiz sitemap temporarily unavailable');

    }

  }

  app.get(['/api/sitemap-quizzes', '/sitemap-quizzes.xml'], sitemap);

  app.use(async (req, res, next) => {

    if (!['GET', 'HEAD'].includes(req.method)) return next();

    if (req.query?.seo === 'quiz-sitemap') return sitemap(req, res);

    const path = req.path || '';

    const topic = path.match(/^\/([a-z]{2})\/quiz\/topic\/([^/]+)\/?$/);
    if (topic || req.query?.seo === 'quiz-topic') {
      const lang = topic?.[1] || req.query.lang;
      const key = topic?.[2] || req.query.topic;
      if (!LANGS.includes(lang) || !Object.keys(topics[lang].types).includes(key))
        return res.set('Cache-Control','no-store').status(404).send('Quiz collection not found');
      const { name, intro } = topics[lang].types[key];
      const slug = 'quiz/topic/' + key;
      try {
        const [shell, items] = await Promise.all([templateLoader(), listCache(lang + ':' + slug, async () => {
          const data = await readCollection(options.publicClient || db, lang, key, undefined, true);
          return data.filter(q => UUID.test(q.id) && q.title).map(({ id, title }) => ({ id, title }));
        })]);
        const seo = { ...getQuizSeo(lang, undefined, origin), name, slug, items,
          title: name + ' | ' + (lang === 'ko' ? '원픽게임' : 'OnePickGame'),
          description: intro, canonical: origin + '/' + lang + '/' + slug };
        const base = '/' + lang + '/quiz';
        const body = '<main><a href="' + base + '">' + esc(COPY[lang].name) + '</a><h1>' + esc(name) +
          '</h1><p>' + esc(intro) + '</p>' + topicLinks(lang) + '<ul>' + items.map(q =>
            '<li><a href="' + base + '/' + q.id + '">' + esc(q.title) + '</a></li>').join('') + '</ul></main>';
        const html = renderHtml(shell, seo, body, items.length > 0);
        return res.set('Cache-Control',items.length ? PUBLIC_CACHE : 'no-store').type('html').send(html);
      } catch (error) {
        console.error('Quiz collection unavailable', error?.message);
        return res.set('Cache-Control','no-store').status(503).send('Quiz collection temporarily unavailable');
      }
    }

    const legacy = path.match(/^\/quiz(?:\/(.*))?\/?$/);

    if (legacy) {

      const suffix = legacy[1] ? '/' + legacy[1].replace(/\/+$/, '') : '';

      const query = new URL(req.originalUrl, origin).search;

      return res.redirect(308, '/' + DEFAULT_QUIZ_LANGUAGE + '/quiz' + suffix + query);

    }

    const route = path.match(/^\/([a-z]{2})\/quiz(?:\/([^/]+))?\/?$/i);

    const kind = route ? (route[2] === 'create' ? 'quiz-create' : route[2] ? 'quiz-detail' : 'quiz-list') : req.query?.seo;

    if (!['quiz-list', 'quiz-detail', 'quiz-create'].includes(kind)) return next();

    const lang = String(route?.[1] || req.query.lang || DEFAULT_LANGUAGE).toLowerCase();

    if (!LANGS.includes(lang)) return res.set('Cache-Control', 'no-store').status(404).send('Unsupported language');

    const id = String(route?.[2] || req.query.id || '');

    const detail = kind === 'quiz-detail';

    const creator = kind === 'quiz-create';

    if (detail && !UUID.test(id)) return res.set('Cache-Control', 'no-store').status(404).send('Quiz not found');

    try {

      const params = new URLSearchParams({...Object.fromEntries(new URL(req.originalUrl || '/', origin).searchParams), ...req.query});
      const listMeta = getListSeo('quiz', lang, params);
      const sort = params.get('sort') === 'latest' ? 'latest' : 'popular';

      let data = null;
      let latestLinks = [];
      let pageShell;

      if (!creator && (detail || listMeta.indexable)) {

        const client = detail ? db : options.publicClient || db;
        const query = client.from('quizzes').select(detail ? fields :
          'id,title,title_translations,original_language,source_worldcup_ids').is('deleted_at', null).eq('is_published', true);
        if (detail) {
          const result = await readQuizDetail(req, id, () => query.eq('id', id).maybeSingle());
          if (result.error) throw result.error;
          data = result.data;
        } else {
          const key = [lang, listMeta.category, sort].join(':');
          const list = listCache(key, async () => {
            if (listMeta.category !== 'all') query.eq('category', listMeta.category);
            const automatic = listMeta.category === 'all' && sort === 'popular';
            const request = filterPlayable(query, lang)
              .order(sort === 'latest' ? 'created_at' : 'play_count', {ascending:false})
              .order('id', {ascending:true}).limit(automatic ? 20 : 10);
            const result = await (request.abortSignal ? request.abortSignal(AbortSignal.timeout(5500)) : request);
            if (result.error || !Array.isArray(result.data)) throw result.error || Error('INVALID_QUIZ_LIST');
            const rows = await contentTitle.enrichWorkTitles(client, result.data, lang);
            return automatic ? rows.filter(row => showWork(row, row.source_worldcup_ids || [])).slice(0, 10) : rows;
          });
          const latest = options.discovery ? discoverySeo.optional(options.discovery.latest('quiz', lang, listMeta.category)) : [];
          const [rows, recentlyAdded, shell] = await Promise.all([list, latest, templateLoader()]);
          pageShell = shell;
          data = rows;
          const listed = new Set(rows.map(quiz => '/' + lang + '/quiz/' + quiz.id));
          latestLinks = recentlyAdded.filter(quiz => !listed.has(quiz.href));
        }

        if (detail && !data) return res.set('Cache-Control', 'no-store').status(404).send('Quiz not found');

      }

      async function previewMetadata() {
        const description = localized(data.description_translations, data.description, lang);
        const fallback = socialImage('', origin);
        if (!description || description.includes(',') || socialImage(data.thumbnail_url, origin) === fallback) {
          // Preview media and source titles depend only on the verified quiz.
          try {
            const withPrompts = Boolean(description);
            const preview = await readQuizPreview(req, id + (withPrompts ? ':text' : ':media'),
              () => loadQuizPreview(id, withPrompts));
            const seo_questions = preview.data.seo_questions;
            const seo_image_url = seo_questions.map(q => socialImage(q.image_url, origin))
              .find(image => image !== fallback);
            return { seo_questions, seo_image_url };
          } catch (error) {
            console.warn('Quiz SEO image fallback failed:', error.message);
          }
        }
      }

      if (detail && data) {
        const [[titled], preview, shell] = await Promise.all([
          contentTitle.enrichWorkTitles(db, [data]),
          previewMetadata(),
          templateLoader(),
        ]);
        data = preview ? { ...titled, ...preview } : titled;
        pageShell = shell;
      }
      const seo = getQuizSeo(lang, detail ? data : undefined, origin);

      if (!detail && !creator) { Object.assign(seo, listMeta); seo.canonical = origin + '/' + lang + '/' + listMeta.slug; seo.items = data || []; }

      if (creator) { seo.slug = 'quiz/create'; seo.canonical = origin + '/' + lang + '/quiz/create'; }

      const indexable = !creator && (detail ? seo.languages.includes(lang) : listMeta.indexable);

      const links = detail || creator

        ? '<a href="' + origin + '/' + lang + '/quiz">' + esc(COPY[lang].name) + '</a>'

        : `<ul data-public-list="quiz" data-lang="${lang}" data-category="${listMeta.category}" data-sort="${sort}">` + (data || []).map(q => '<li><a href="' + origin + '/' + lang + '/quiz/' + encodeURIComponent(q.id) + '">' + esc(contentTitle.workTitle(q, lang)) + '</a></li>').join('') + '</ul>';

      const categories = !detail && !creator && indexable
        ? '<nav>' + ['all', ...QUIZ_HOME_CATEGORIES].map(category => {
          const target = getListSeo('quiz', lang, 'category=' + category);
          const label = category === 'all' ? COPY[lang].name : target.heading;
          const current = category === listMeta.category ? ' aria-current="page"' : '';
          return '<a href="/' + lang + '/' + esc(target.slug) + '"' + current + '>' + esc(label) + '</a>';
        }).join(' · ') + '</nav>' : '';

      const visibleHeading = detail ? seo.name : (seo.heading || seo.name);

      const sections = detail && options.discovery && indexable
        ? await options.discovery.quizSections(data,lang).catch(() => null)
        : null;
      const body = '<main><h1>' + esc(visibleHeading) + '</h1><p>' + esc(seo.description) + '</p>' + (detail ? '<img src="' + esc(seo.image) + '" alt="' + esc(seo.name) + '" style="max-width:100%;height:auto;">' : '') + links + categories +
        (categories && listMeta.category === 'all' ? topicLinks(lang) : '') +
        discoverySeo.block(latestLinks,lang,'latest') +
        discoverySeo.block(sections?.relatedQuizzes,lang,'related-quizzes') + discoverySeo.block(sections?.links,lang,'quiz-topic') + discoverySeo.block(sections?.recentQuizzes,lang,'recent-quizzes') +
        (!detail && !creator && indexable && listMeta.category === 'all' ? renderGameGuide(lang,'quiz') : '') + '</main>';

      const shell = pageShell ?? await templateLoader();
      const html = renderHtml(shell, seo, body, indexable);
      if (!detail && !creator && indexable) {
        res.set('Link', '<' + publicOrigin + '>; rel=preconnect; crossorigin');
      }

      res.set('Cache-Control', creator || !indexable ? 'no-store' : PUBLIC_CACHE);
      if (!indexable) res.set('X-Robots-Tag', 'noindex, follow');

      res.type('html').send(html);

    } catch (error) {

      console.error('Quiz SEO failed:', error.message);

      res.set('Cache-Control', 'no-store').status(503).send('Quiz temporarily unavailable');

    }

  });

};

module.exports.renderHtml = renderHtml;

