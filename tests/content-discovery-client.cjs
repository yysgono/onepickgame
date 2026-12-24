const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),babel=require('@babel/core');
const {JSDOM}=require('jsdom');
const id='00000000-1000-4000-8000-000000000005',target='00000000-1000-4000-8000-000000000006';
test('client reuses initial links; SPA navigation only fetches public discovery and strips unrelated links',async()=>{
 const dom=new JSDOM('<div id="root"></div><section data-discovery="quiz-topic"><ul><li><a href="/ko/quiz/'+id+'">새 퀴즈</a></li></ul></section>',{url:'https://www.onepickgame.com/ko/quiz/'+id});
 const saved={window:global.window,document:global.document,fetch:global.fetch,IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const React=require('react'),{act}=React,{createRoot}=require('react-dom/client');
 let location={pathname:'/ko/quiz/'+id,search:''};
 let calls=[];
 global.fetch=async(url,options)=>{
  calls.push([url,options.credentials]);
  return new Response(JSON.stringify({links:[...(url.includes('kind=tier')?[{href:'/ko/tier-list/'+target,label:'신규 티어표'},{href:'/ko/tier-list/'+id,label:'현재 티어표'}]:[]),{href:'/ko/mytop9/'+target,label:'관련 구절판'},{href:'https://example.net',label:'External'},{href:'javascript:alert(1)',label:'Bad'}],latestWorldcups:[{href:'/ko/select-round/'+target,label:'최신 월드컵',image:'https://example.com/recent.jpg'},{href:'/ko/mytop9/'+target,label:'다른 모드'}]}),{headers:{'content-type':'application/json'}});
 };
 const source=fs.readFileSync('src/components/ContentDiscoveryLinks.js','utf8');
 const code=babel.transformSync(source,{babelrc:false,configFile:false,presets:[['@babel/preset-env',{targets:{node:'current'}}],['@babel/preset-react',{runtime:'automatic'}]]}).code;
 const mod={exports:{}};
 new Function('require','module','exports',code)(name=>name==='react-router-dom'?{useLocation:()=>location,Link:({to,children,className})=>React.createElement('a',{href:to,className},children)}:name==='../utils/gameMetrics'?{quizReferral:()=>assert.fail('No referral before click')}:name==='./tierList/TierCardPreview'?()=>null:name.endsWith('.css')?{}:name.startsWith('.')?require(path.resolve('src/components',name)):require(name),mod,mod.exports);
 const root=createRoot(document.getElementById('root'));
 const render=()=>act(async()=>root.render(React.createElement(mod.exports.ContentDiscoveryProvider,null,
  React.createElement(mod.exports.RecentWorldcupLinks),
  React.createElement(mod.exports.QuizDiscoveryLinks),
  React.createElement(mod.exports.default))));
 try{
  await render();
  assert.equal(document.querySelector('#root a').textContent,'새 퀴즈');
  assert.deepEqual(calls,[]);
  location={pathname:'/ko/tier-list/'+id,search:''};
  await render();
  assert.deepEqual([...document.querySelectorAll('#root a')].map(a=>a.textContent),['신규 티어표']);
  assert.equal(document.querySelector('[data-discovery=latest-tier-lists] h2').textContent,'최근 만들어진 티어표');
  assert.deepEqual(calls,[['/api/content-discovery?kind=tier&lang=ko&id='+id,'omit']]);
  location={pathname:'/ko/select-round/'+id,search:''};
  await render();
  assert.equal(document.querySelector('.round-recent-worldcups h2').textContent,'최근 만들어진 월드컵');
  assert.deepEqual([...document.querySelectorAll('.round-recent-worldcups a')].map(a=>a.textContent),['최신 월드컵']);
  assert.equal(document.querySelector('.round-recent-card img').src,'https://example.com/recent.jpg');
  assert.equal(document.querySelector('.round-recent-card img').getAttribute('loading'),'lazy');
  assert.equal(document.querySelector('.discovery-links'),null);
  assert.equal(calls.at(-1)[0],'/api/content-discovery?kind=worldcup&lang=ko&id='+id);
  for(const value of [{pathname:'/ko/quiz',search:''},{pathname:'/ko/quiz',search:'?mine=1'},{pathname:'/ko/quiz/create',search:''},{pathname:'/ko/match/'+id+'/8',search:''}]){
   location=value;await render();assert.equal(document.querySelector('#root a'),null);
  }
  assert.equal(calls.length,2);
 }finally{await act(async()=>root.unmount());dom.window.close();Object.assign(global,saved);}
});
