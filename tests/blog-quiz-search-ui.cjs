const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const babel = require('@babel/core');
const fs = require('node:fs');
const path = require('node:path');
const dom = new JSDOM('<div id="root"></div>',{pretendToBeVisual:true,url:'https://www.onepickgame.com/en/blog'});
Object.assign(global,{requestAnimationFrame:dom.window.requestAnimationFrame,cancelAnimationFrame:dom.window.cancelAnimationFrame,window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT:true});
const React = require('react');
const {act}=React;
const {createRoot} = require('react-dom/client');
const {MemoryRouter,Routes,Route}=require('react-router-dom');
const {HelmetProvider}=require('react-helmet-async');
const blogSeo = require('../src/seo/blogSeo');
const postRows = Array.from({length: 25}, (_,i)=>({
  id:i+10000,language:'en',slug:'article-'+i,title:'Article '+i,description:'Test article '+i
}));
const db={from(){return {
  select(){return this},eq(){return this},order(){return this},
  async range(a,b){return {data:postRows.slice(a,b+1)}}
}}};
function load(file,mocks) {
  const abs = path.resolve(file);
  const code=babel.transformFileSync(abs,{babelrc:false,configFile:false,presets:[['@babel/preset-env',{targets:{node:'current'}}],'@babel/preset-react']}).code;
  const m={exports:{}};
  const local=k=>Object.hasOwn(mocks,k) ? mocks[k] : k.startsWith('.') ? require(path.resolve(path.dirname(abs),k)) : require(k);
  new Function('require','module','exports',code)(local,m,m.exports);
  return m.exports.default;
}
const Seo=load('src/seo/Seo.js',{});
const Blog=load('src/components/BlogPage.js',{
  './communityPublishing.css':{}, './SitePublishing':{useSitePublisher:()=>false},
  './communityUi':{getCommunityUi:()=>({more:'Load more',blog:'Blog'})}, '../utils/supabaseClient':{supabase:db},
  '../seo/Seo':{__esModule:true,default:Seo}
});
const el=React.createElement;
const root=createRoot(document.getElementById('root'));
async function render(node) {
  await act(async()=>{root.render(el(HelmetProvider,null,node));});
}
async function archive(page) {
  await render(el(MemoryRouter,{key:page,initialEntries:['/en/blog?page='+page],future:{v7_startTransition:true,v7_relativeSplatPath:true}},
    el(Routes,null,el(Route,{path:'/:lang/blog',element:el(Blog)}))));
}
(async()=>{
  await archive(1);
  assert.equal(document.querySelectorAll('.blog-card').length,12);
  const next=document.querySelector('a.blog-load-more');
  assert.equal(next.pathname+next.search,'/en/blog?page=2');
  await act(async()=>{next.click()});
  assert.equal(document.querySelectorAll('.blog-card').length,24);
  assert.equal(document.querySelector('a.blog-load-more').search,'?page=3');
  await archive(2);
  assert.equal(document.querySelector('.blog-card-title').textContent,'Article 12');
  assert.equal(document.querySelectorAll('.blog-card').length,12);
  const props={lang:'en',slug:'blog/test-english',title:'Example',description:'Guide',type:'article',hreflangLangs:['ko','en'],hreflangSlugs:{ko:'blog/test-ko',en:'blog/test-english'},structuredData:blogSeo.postData('https://www.onepickgame.com',{...postRows[0],slug:'test-english'})};
  await render(el(Seo,{...props}));
  const {Helmet}=require('react-helmet-async');
  await render(el(React.Fragment,null,el(Seo,props),el(Helmet,{defer:false})));
  const meta=q=>document.head.querySelector(q);
  assert.equal(meta('link[hreflang="ko"]').href,'https://www.onepickgame.com/ko/blog/test-ko');
  assert.equal(meta('link[hreflang="x-default"]').href,'https://www.onepickgame.com/ko/blog/test-ko');
  assert.equal(meta('link[rel="canonical"]').href,'https://www.onepickgame.com/en/blog/test-english');
  assert.equal(JSON.parse(meta('script[type="application/ld+json"]').textContent)['@type'],'BlogPosting');
  await act(async()=>root.unmount());
  const quiz=fs.readFileSync('src/components/QuizPage.js','utf8');
  const panels=quiz.match(/<div className="home-activity-column" data-nosnippet="true">\s*\{renderQuizActivityPanel\(\{\s*title: quizActivityCopy\.recent(Created|Played)/g);
  assert.equal(panels?.length,2);
  assert(!quiz.includes('<aside className="home-activity-panel" data-nosnippet'));
  assert(quiz.includes('<div className="home-intro-column">'));
  assert(quiz.includes('textOverflow: "ellipsis"'));
  const params=require('../src/seo/listSeo').getListSeo('quiz','ko');
  assert(params.indexable && params.description.includes('사진 속 아이돌'));
  console.log('PASS: blog pagination and load more, localized canonical and hreflang, article schema, two quiz activity columns and introduction');
})().catch(e=>{console.error(e);process.exitCode=1});
