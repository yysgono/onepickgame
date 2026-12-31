const fs=require('fs'),path=require('path'),assert=require('assert/strict'),babel=require('@babel/core');const{JSDOM}=require('jsdom');const dom=new JSDOM('<div id="root"></div>',{url:'https://www.onepickgame.com/ko/quiz',pretendToBeVisual:true});Object.assign(global,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement});global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{createRoot}=require('react-dom/client'),{act,Simulate}=require('react-dom/test-utils'),{MemoryRouter}=require('react-router-dom');let calls=[],observers=[];window.innerWidth=1600;window.IntersectionObserver=class{constructor(cb){this.cb=cb;observers.push(this)}observe(){}disconnect(){}};
let includeHidden=false;
const cache={};function load(file){file=path.resolve(file);if(cache[file])return cache[file].exports;const mod={exports:{}};cache[file]=mod;const code=babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,presets:[['@babel/preset-env',{targets:{node:'current'}}],['@babel/preset-react',{runtime:'classic'}]],babelrc:false,configFile:false}).code;new Function('require','module','exports',code)(name=>{if(name.endsWith('/supabaseClient'))return {supabase:{}};if(name.endsWith('.css'))return{};if(name.endsWith('supabaseQuizApi'))return{getQuizPage:async args=>{calls.push(args);const n=args.category==='food'?0:args.pageSize;return{items:Array.from({length:n},(_,i)=>({id:args.category+(args.offset+i),title:includeHidden&&args.offset+i===1?'성인 배우 퀴즈':'Question '+i,question_count:10})),hasMore:n>0,nextOffset:args.offset+n};}};if(name==='./MediaRenderer')return{default:()=>null};if(name.startsWith('.')){let target=path.resolve(path.dirname(file),name);if(target.endsWith('.json'))return require(target);if(!path.extname(target))target+='.js';return load(target);}return require(name);},mod,mod.exports);return mod.exports;}
(async()=>{
 const{createQuizListPager}=load('src/utils/quizListPager.js');let resolve,requests=[];const pager=createQuizListPager({pageSize:5,fetchPage:args=>{requests.push(args);return new Promise(r=>resolve=r)}});const pending=pager.loadMore(5);await Promise.resolve();pager.setPageSize(2);resolve({items:Array.from({length:5},(_,id)=>({id})),nextOffset:5,hasMore:true});assert.equal(await pending,5);assert.equal(pager.snapshot().error,null);assert.equal(requests.length,1);pager.dispose();assert.equal(await pager.loadMore(9),false);
 const root=createRoot(document.getElementById('root'));const Page=load('src/components/QuizCategorySections.js').default;const c={game:'게임',person:'인물',animals_plants:'동물·식물',animation:'애니',food:'음식',sports:'스포츠',knowledge:'지식',other:'기타',...load('src/utils/contentCategories.js').quizBrowseCategoryLabels('ko'),questions:'문제',plays:'회',playNow:'시작',loading:'로딩'};
 const wait=()=>new Promise(r=>setTimeout(r,10));await act(async()=>{root.render(React.createElement(MemoryRouter,null,React.createElement(Page,{lang:'ko',contentLanguage:'ko',sort:'popular',c})));await wait()});assert.equal(calls.length,1);assert.equal(calls[0].pageSize,4);assert.equal(calls[0].category,'knowledge');assert(document.querySelector('.quiz-category-row > header .quiz-category-all'));assert(document.querySelector('.quiz-category-carousel > .quiz-category-arrow-next'));assert.equal(document.querySelectorAll('.quiz-category-card').length,4);assert.equal(document.querySelector('.quiz-category-all').getAttribute('href'),'/ko/quiz?category=knowledge');
 await act(async()=>{Simulate.click(document.querySelector('.quiz-category-arrow-next'));await wait()});assert.equal(calls.length,2);assert.equal(calls[1].offset,4);
 await act(async()=>{observers[0].cb([{isIntersecting:true}]);await wait()});assert.equal(calls.length,3);assert.equal(calls[2].category,'animals_plants');
 await act(async()=>{Simulate.click(document.querySelector('.quiz-more-categories'));await wait()});
 const people=[...document.querySelectorAll('.quiz-category-row h2 a')].find(link=>link.textContent==='연예인');
 assert.equal(people.getAttribute('href'),'/ko/quiz?category=entertainment');
 await act(async()=>{observers[3].cb([{isIntersecting:true}]);await wait()});
 assert.equal(calls.at(-1).category,'entertainment');
 assert(people.closest('.quiz-category-row').querySelector('.quiz-category-card'));
 // Filter only automatic rows, without loading extra pages or skipping the next safe card.
 includeHidden=true;
 calls=[];
 await act(async()=>{root.render(React.createElement(MemoryRouter,null,React.createElement(Page,{key:'filtered',lang:'ko',contentLanguage:'ko',sort:'popular',c})));await wait()});
 assert.equal(calls.length,1);
 assert.equal(document.querySelectorAll('.quiz-category-card').length,3);
 assert(!document.body.textContent.includes('성인 배우'));
 await act(async()=>{Simulate.click(document.querySelector('.quiz-category-arrow-next'));await wait()});
 assert.equal(calls.length,2);
 assert.equal(calls[1].offset,4);
 assert.equal(document.querySelector('.quiz-category-card').getAttribute('href'),'/ko/quiz/knowledge4');
 const Nav=load('src/components/NavigationLink.js').default;await act(async()=>root.render(React.createElement(MemoryRouter,null,React.createElement(Nav,{to:'/ko/quiz',appearance:'button'},'Quiz'))));const link=document.querySelector('a');assert.equal(link.tagName,'A');assert.equal(link.href,'https://www.onepickgame.com/ko/quiz');const middle=new window.MouseEvent('click',{button:1,bubbles:true,cancelable:true});link.dispatchEvent(middle);assert.equal(middle.defaultPrevented,false);await act(async()=>root.unmount());
 console.log('PASS: visible-category only, initial card range, next-page on click, viewport activation, resize during request, disposal, category href and native middle-click');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>window.close());
