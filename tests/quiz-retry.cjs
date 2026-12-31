const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const {JSDOM} = require('jsdom');
const {LANGUAGES} = require('../src/seo/sitePaths');
const dom = new JSDOM('<div id="root"></div>', {url:'https://example.org/ko/quiz/test'});
const {window} = dom;
Object.assign(global, {window, document:window.document, sessionStorage:window.sessionStorage,
  IS_REACT_ACT_ENVIRONMENT:true, requestAnimationFrame:fn => { frame = fn; }});
window.HTMLElement.prototype.scrollIntoView = () => {};
window.scrollTo = () => {};
const React = require('react');
const {createRoot} = require('react-dom/client');
const {act} = React;
function load(file, deps) {
  const {code} = babel.transformFileSync(file, {configFile:false, babelrc:false,
    presets:['@babel/preset-react'], plugins:['@babel/plugin-transform-modules-commonjs']});
  const exports = {};
  new Function('require','exports',code)(key => deps[key] || (() => null), exports);
  return exports;
}
const copy = load('src/components/components/quizCopy.js', {
  '../../utils/contentCategories':require('../src/utils/contentCategories')
});
let lang, plays, saves, frame, compact, picks;
const questions=Array.from({length:6},(_,id)=>({id:String(id),question_text:'Q',question_type:'multiple_choice',options:['A','B'],correct_index:0}));
const Page = load('src/components/QuizDetailPage.js', {
  react:React,
  'react-router-dom':{useParams:()=>({lang,id:'test'}),useLocation:()=>({}),useNavigate:()=>()=>{},Link:()=>null},
  'react-i18next':{useTranslation:()=>({i18n:{language:lang}})},
  './components/quizCopy':copy,
  './quizMakerCopy':{getQuizMakerCopy:()=>({multipleChoice:'MC'})},
  '../utils/contentTitle':{workTitle:q=>q?.title || ''},
  '../utils/quizFormats':load('src/utils/quizFormats.js',{}),
  '../utils/gameMetrics':{startMetric(){},finishMetric(){},quizReferral(){}},
  '../seo/quizSeo':{getQuizSeo:()=>({languages:LANGUAGES}),socialImage:()=>''},
  './ContentDiscoveryLinks':{useRelatedQuizzes:()=>[],QuizDiscoveryLinks:()=>null,RelatedQuizCards:()=>null},
  './MediaRenderer':{getYoutubeId:()=>null},
  './WatchLink':{youtubeWatchUrl:()=>null},
  '../utils/supabaseClient':{supabase:{auth:{getUser:async()=>({data:{}})}}},
  '../utils/supabaseQuizApi':{
    getQuiz:async()=>({id:'test',title:'Quiz',original_language:'ko'}),
    getQuizQuestions:async(id,options)=>{
      assert.equal(options.outline,true);
      return compact ? questions.map(({id,question_type})=>({id,question_type,outline:true})) : questions;
    },
    getQuizSelection:async(id,ids,ox)=>{
      assert.equal(ox,false);
      assert.equal(new Set(ids).size,ids.length);
      picks.push(ids.length);
      return {rows:ids.map(key=>questions[Number(key)]),pool:[]};
    },
    incrementQuizPlay:()=>plays++, saveQuizAttempt:async data=>saves.push(data.attemptToken),
    getQuizRankingStats:async()=>null, getQuizzes:async()=>[],
  },
}).default;
async function click(label) {
  const button = [...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label);
  assert(button && !button.disabled, lang+' missing '+label);
  await act(async()=>button.click());
}
(async()=>{
  for (compact of [false,true]) for (lang of LANGUAGES) {
    picks=[];
    sessionStorage.clear();
    plays=0;
    saves=[];
    const root=createRoot(document.getElementById('root'));
    const c=copy.getQuizCopy(lang);
    const count=n=>c.totalQuestions.replaceAll('{{count}}',String(n));
    await act(async()=>root.render(React.createElement(Page)));
    assert.deepEqual(picks,[]);
    const quickStart=document.querySelector('.quiz-setup-summary .quiz-setup-start');
    assert(quickStart && !quickStart.disabled);
    assert(quickStart.textContent.includes('6'),lang+' caps quick start to available questions');
    await act(async()=>document.querySelector('.quiz-setup-configure').click());
    assert.equal(document.activeElement.textContent,c.questionCount);
    await click(count(1));
    assert(quickStart.textContent.includes('1'),lang+' reflects question selection');
    await act(async()=>quickStart.click());
    assert.deepEqual(picks,compact?[1]:[]);
    await click('B');
    await click(c.submitChoice);
    await click(c.resultView);
    const saved = sessionStorage.getItem('quiz-result:test');
    assert(saved);
    await click(c.retry);
    frame();
    assert.equal(sessionStorage.getItem('quiz-view-phase:test'),'setup');
    assert.equal(document.activeElement.textContent,c.questionCount);
    assert.equal(sessionStorage.getItem('quiz-result:test'), saved);
    assert.equal(plays,1);
    assert.deepEqual(saves,[JSON.parse(saved).attemptToken]);
    assert(document.body.textContent.includes(c.viewRecentResult));
    await click(count(5));
    await click(c.startQuiz);
    assert.equal(plays,2);
    assert.deepEqual(picks,compact?[1,5]:[]);
    assert(document.body.textContent.includes('1 / 5'));
    await act(async()=>root.unmount());
  }
  console.log('PASS: quiz retry returns to setup before another play in',LANGUAGES.length,'languages');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>window.close());
