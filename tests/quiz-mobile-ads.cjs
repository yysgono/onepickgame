const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {JSDOM} = require('jsdom');
const {MOBILE_QUERY, hideHeaderBanner, isInteractive} = require('../src/ads/mobilePolicy');
const locales = require('../src/utils/siteLanguages.json').map(([lang]) => lang);
const el = React.createElement;

test('only the mobile affiliate banner is suppressed on quiz listings', () => {
  assert.equal(MOBILE_QUERY, '(max-width: 767px)');
  for (const lang of locales) {
    for (const suffix of ['/quiz', '/quiz/']) {
      assert.equal(hideHeaderBanner('/' + lang + suffix), true);
      assert.equal(isInteractive('/' + lang + suffix), false);
    }
    assert.equal(isInteractive('/' + lang + '/quiz/123'), true);
    assert.equal(hideHeaderBanner('/' + lang + '/tier-list'), false);
  }
});

// Render both real layout components without network, account or Google ad requests.
function component(name, deps) {
  const {code} = babel.transformSync(fs.readFileSync('src/components/' + name + '.js','utf8'), {
    presets: [['@babel/preset-env',{targets:{node:'current'}}], '@babel/preset-react'],
    configFile:false, babelrc:false,
  });
  const exports = {};
  new Function('exports','require', code)(exports, key => deps[key] || (() => null));
  return exports.default;
}

test('quiz listing places at most one manual slot after content on phones and keeps desktop order', t => {
  let lang, search, n;
  const deps = {
    react: React,
    'react-router-dom': {
      useLocation: () => ({search, pathname:'/' + lang + '/quiz'}),
      useParams: () => ({lang}), useNavigate: () => () => {},
      Link: ({children,to,className}) => el('a',{href:to,className},children),
    },
    'react-i18next': {useTranslation: () => ({i18n:{language:lang}, t:k=>k})},
    '../ads/AdExclusionProvider': {useMobileViewport: () => window.innerWidth <= 767},
    '../utils/contentCategories': require('../src/utils/contentCategories'),
    '../utils/contentTitle': {workTitle:q=>q.id},
    '../utils/newLanguageUi': {localizeExtraUi:x=>x},
    '../utils/supabaseQuizApi': {QUIZ_LANGUAGES:locales.map(code=>({code}))},
    '../seo/quizSeo': {getQuizSeo:()=>({})},
    '../seo/listSeo': {getListSeo:()=>({heading:'Quiz'})},
    '../seo/homeSearchTerms': {searchLabel:s=>s},
    '../hooks/useQuizPages': () => ({rows:Array.from({length:n},(_,id)=>({id}))}),
    './components/quizCopy': {getQuizCopy:()=>({create:'Create',search:'Search'})},
    './quizCategoryHomeCopy.json': require('../src/components/quizCategoryHomeCopy.json'),
    './quizCardSummary': {quizCardSummary:()=>''},
    './QuizTopics': {QuizTopicNav:()=>null},
    './QuizPreview': {QuizPreview:()=>el('article')},
    './GameSearchTerms': {__esModule:true, default:()=>el('div',{id:'terms'}), useTypedSearch:()=>()=>{}},
  };
  deps['./PageIntro'] = component('PageIntro',deps);
  deps['./QuizCategorySections'] = component('QuizCategorySections',deps);
  const QuizPage = component('QuizPage',deps);
  const original = global.window;
  t.after(()=>{if (original === undefined) delete global.window; else global.window = original;});
  function render(width, filter='', count=10, allowed=true) {
    global.window = {innerWidth:width};
    search=filter;
    n=count;
    const listingAd=allowed ? el('ins',{className:'listing-ad'}) : null;
    const html=renderToStaticMarkup(el(QuizPage,{listingAd}));
    return JSDOM.fragment(html);
  }
  for (lang of locales) {
    const page=render(402);
    assert.equal(page.querySelectorAll('ins').length,1);
    assert.equal(page.querySelectorAll('#mobile-quiz-intro ins').length,0);
    assert.equal(page.querySelector('#mobile-quiz-list ins').previousElementSibling.className,'quiz-category-row');
  }
  lang='ko';
  for (const width of [320,390,650,651,767,768,1200]) {
    const page=render(width);
    const rows=[...page.querySelectorAll('.quiz-category-row,ins')];
    assert.equal(rows.length,5);
    assert.equal(rows.findIndex(x=>x.matches('ins')),width<=767?2:0);
    assert.equal(!!page.querySelector('#mobile-quiz-list'),width<=767);
    assert.equal(!!page.querySelector('header.mobile-quiz-heading + #mobile-quiz-search'),width<=767);
    assert.equal(!!page.querySelector('.page-intro'),width>767);
    assert.equal(page.querySelectorAll('.page-create-button').length,1);
    assert.equal(page.querySelectorAll('input[type="search"]').length,1);
    if (width<=767) {
      const results=render(width,'?category=knowledge');
      assert.equal(results.querySelectorAll('ins').length,1);
      assert.ok(results.querySelector('.quiz-mobile-results > ins:nth-child(7)'));
      assert.equal(render(width,'?category=knowledge',6).querySelector('ins'),null);
      assert.equal(render(width,'',10,false).querySelector('ins'),null);
    }
  }
});
