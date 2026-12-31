const fs=require('fs'),path=require('path'),assert=require('assert/strict'),babel=require('@babel/core');const{JSDOM}=require('jsdom');const dom=new JSDOM('<div id="root"></div>',{url:'https://www.onepickgame.com/ko/quiz',pretendToBeVisual:true});Object.assign(global,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement});global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{createRoot}=require('react-dom/client'),{act,Simulate}=require('react-dom/test-utils'),{MemoryRouter}=require('react-router-dom');let calls=[],observers=[];window.innerWidth=390;window.IntersectionObserver=class{constructor(cb){this.cb=cb;observers.push(this)}observe(){}disconnect(){}};
const cache={};function load(file){file=path.resolve(file);if(cache[file])return cache[file].exports;const mod={exports:{}};cache[file]=mod;const code=babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,presets:[['@babel/preset-env',{targets:{node:'current'}}],['@babel/preset-react',{runtime:'classic'}]],babelrc:false,configFile:false}).code;new Function('require','module','exports',code)(name=>{if(name.endsWith('/supabaseClient'))return {supabase:{}};if(name.endsWith('.css'))return{};if(name.endsWith('supabaseQuizApi'))return{getQuizPage:async args=>{calls.push(args);const n=args.category==='food'?0:args.pageSize;return{items:Array.from({length:n},(_,i)=>({id:args.category+(args.offset+i),title:'Question '+i,question_count:10})),hasMore:n>0,nextOffset:args.offset+n};}};if(name==='./MediaRenderer')return{default:()=>null};if(name.startsWith('.')){let target=path.resolve(path.dirname(file),name);if(target.endsWith('.json'))return require(target);if(!path.extname(target))target+='.js';return load(target);}return require(name);},mod,mod.exports);return mod.exports;}

global.requestAnimationFrame=fn=>{fn();return 1;};
(async()=>{
 const root=createRoot(document.getElementById('root')),Page=load('src/components/QuizCategorySections.js').default;
 const c={knowledge:'상식',animation:'애니',sports:'스포츠',entertainment:'엔터',game:'게임',food:'음식',other:'기타',questions:'문제',plays:'플레이',playNow:'지금 풀기',loading:'로딩'};
 const wait=()=>new Promise(r=>setTimeout(r,10));
 await act(async()=>{root.render(React.createElement(MemoryRouter,null,React.createElement(Page,{lang:'ko',contentLanguage:'ko',sort:'popular',c})));await wait()});
 assert.equal(calls.length,1);assert.equal(calls[0].pageSize,2);assert.equal(document.querySelectorAll('.quiz-category-card').length,2);
 const track=document.querySelector('.quiz-category-cards');
 const firstCard=track.firstElementChild;
 assert.equal(firstCard.getAttribute('href'),'/ko/quiz/'+calls[0].category+'0');
 Object.defineProperty(track,'clientWidth',{value:320});Object.defineProperty(track,'scrollWidth',{get(){return track.querySelectorAll('.quiz-category-card').length*312;}});track.firstElementChild.getBoundingClientRect=()=>({width:300});track.scrollTo=({left})=>{track.scrollLeft=left;};
 await act(async()=>{Simulate.click(document.querySelector('.quiz-category-arrow-next'));await wait()});assert.equal(track.scrollLeft,312);assert.equal(calls.length,1,'Move to already loaded second card without fetching');
 await act(async()=>{Simulate.scroll(track);Simulate.scroll(track);await wait()});assert.equal(calls.length,2);assert.equal(calls[1].offset,2);assert.equal(calls[1].pageSize,2);assert.equal(document.querySelectorAll('.quiz-category-card').length,4);
 assert.equal(track.firstElementChild,firstCard,'Previously loaded cards remain mounted');
 await act(async()=>{window.innerWidth=1600;window.dispatchEvent(new window.Event('resize'));await wait()});assert.equal(calls.length,2,'Desktop switch reuses loaded cards');
 await act(async()=>root.unmount());console.log('PASS: mobile initial two cards, next-arrow native scroll, swipe-end loads only next two, duplicate-scroll deduplication, earlier cards preserved, desktop cache reuse');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>window.close());
