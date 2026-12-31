'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {transformSync} = require('@babel/core');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {JSDOM} = require('jsdom');
const categories = require('../src/utils/contentCategories');
const el = React.createElement;
const empty = () => null;
const Link = ({to, className, children, 'aria-current': current}) =>
  el('a', {href: to, className, 'aria-current': current}, children);

// Exercise the visible layout without loading the editor, ads or database.
function load(name, mocks = {}) {
  const source = fs.readFileSync('src/components/' + name + '.js', 'utf8');
  const {code} = transformSync(source, {
    configFile: false, babelrc: false, presets: ['@babel/preset-react'],
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const exports = {};
  const deps = {react: React, 'react-router-dom': {Link}, ...mocks};
  new Function('exports', 'require', code)(exports, key => deps[key] || empty);
  return exports;
}

test('tier home keeps templates, maker, separate searches and the selected collection sort', () => {
  let search = '';
  const Tier = load('TierListPage', {
    react: {...React, lazy: () => empty},
    'react-router-dom': {Link, useLocation: () => ({search}), useNavigate: () => empty},
    'react-i18next': {useTranslation: () => ({t: key => key, i18n: {language: 'ko'}})},
    '@supabase/supabase-js': {createClient: () => ({})},
    './catalog/labels.json': require('../src/components/catalog/labels.json'),
    './catalog/TemplateDirectory': {useDirectory: () => ({templates: []}), TemplateDirectory: empty, Highlights: empty},
    './GameSearchTerms': {__esModule: true, default: empty, useTypedSearch: () => empty},
    './TierTagTools': {normalizeTags: () => []},
    '../seo/listSeo': require('../src/seo/listSeo'),
    '../seo/homeSearchTerms': {searchLabel: x => x},
    '../utils/tierSearchFilter': {tierPresetSearchFilter: () => ''},
  }).default;
  for (const [query, sort] of [['', 'latest'], ['?category=game&sort=popular', 'popular'], ['?sort=invalid', 'latest']]) {
    search = query;
    const page = JSDOM.fragment(renderToStaticMarkup(el(Tier)));
    assert.ok(page.querySelector('.tier-maker-anchor'));
    assert.equal(page.querySelectorAll('form[role=search]').length, 2);
    const category = page.querySelector('#tier-presets a[aria-current=page]');
    assert.equal(category.href, '/ko/tier-list' + (query.includes('category=game') ? '?category=game' : ''));
    const selected = page.querySelectorAll('.tier-community-filters [aria-pressed=true]');
    assert.equal(selected.length, 1);
    assert.equal(selected[0].textContent, 'tierList.sort.' + sort);
  }
});

test('quiz rows use the shared category order and localized links', () => {
  const {getQuizCopy} = load('components/quizCopy', {'../../utils/contentCategories': categories});
  const Rows = load('QuizCategorySections', {
    '../utils/contentCategories': categories,
    './quizCategoryHomeCopy.json': require('../src/components/quizCategoryHomeCopy.json'),
  }).default;
  for (const lang of require('../src/seo/sitePaths').LANGUAGES) {
    const c = getQuizCopy(lang);
    const render = section => JSDOM.fragment(renderToStaticMarkup(el(Rows, {lang, section, c, sort:'popular'})));
    const links = section => [...render(section).querySelectorAll('h2 a')].map(a => [a.href, a.textContent]);
    const initial = links('all');
    assert.deepEqual(initial, [...links('first'), ...links('remaining')]);
    assert.ok(initial.length > 1);
    assert.deepEqual(initial, categories.QUIZ_HOME_CATEGORIES.slice(0, initial.length)
      .map(key => ['/' + lang + '/quiz?category=' + key, c[key]]));
    assert.ok(render('all').querySelector('.quiz-more-categories'));
    assert.ok(c.entertainment);
  }
});

test('quiz cards keep full width, side controls, centered and bounded captions, and a linked thumbnail', t => {
  const Card = load('QuizCard', {
    './quizCardSummary': load('quizCardSummary'),
    '../ads/EntryLink': Link,
    './MediaRenderer': ({url, alt, style}) => el('img', {src: url, alt, style}),
  }).default;
  const body = renderToStaticMarkup(el(Card, {
    quiz: {description: 'Summary'}, lang: 'en', href: '/en/quiz/id', title: 'A long title',
    image: '/cover.webp', questionCount: 5, plays: 3, copy: {questions:'questions', plays:'plays', playNow:'Play'},
  }));
  const css = fs.readFileSync('src/components/QuizCategorySections.css', 'utf8');
  const {window} = new JSDOM('<style>' + css + '</style><div class="quiz-home-page">' +
    '<button class="quiz-category-arrow-prev"></button>' + body +
    '<button class="quiz-category-arrow-next"></button></div>');
  t.after(() => window.close());
  const find = selector => window.document.querySelector(selector);
  const style = selector => window.getComputedStyle(find(selector));
  assert.equal(style('.quiz-home-page').maxWidth, 'none');
  assert.equal(style('.quiz-category-arrow-prev').left, '0px');
  assert.equal(style('.quiz-category-arrow-next').right, '0px');
  assert.equal(style('.quiz-category-card-body').textAlign, 'center');
  assert.equal(style('h3').textOverflow, 'ellipsis');
  assert.equal(find('h3').title, 'A long title');
  assert.equal(find('a').getAttribute('href'), '/en/quiz/id');
  assert.equal(find('img').alt, 'A long title');
  assert.equal(style('img').objectFit, 'cover');
  assert.match(style('img').objectPosition, /^center (?:[0-4]?\d|50)%$/);
});

test('quiz setup shows a single brand label above the thumbnail', () => {
  const source = fs.readFileSync('src/components/QuizDetailPage.js', 'utf8');
  const start = source.indexOf('{phase === "setup"');
  const end = source.indexOf('{phase === "preparing"', start);
  assert.ok(start >= 0 && end > start);
  const setup = source.slice(start, end);
  assert.equal((setup.match(/<GameBrandLabel\b/g) || []).length, 1);
  assert.ok(setup.indexOf('<GameBrandLabel') < setup.indexOf('{quiz.thumbnail_url'));
});
