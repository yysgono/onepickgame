const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {JSDOM} = require('jsdom');
const html = readFileSync('public/index.html','utf8');
const script = html.match(/<script id="opg-asset-recovery">([\s\S]*?)<\/script>/)[1];
const oldJS='/static/js/main.a1111111.js',oldCSS='/static/css/main.a1111111.css';
const lazyJS='/static/js/345.abc123de.chunk.js',lazyCSS='/static/css/345.abc123de.chunk.css';
const files={'main.js':'/static/js/main.b2222222.js','main.css':'/static/css/main.b2222222.css'};
const flush = ()=>new Promise(done=>setImmediate(done));

function site(t, config={}) {
  const url=new URL(config.page||'/ko/quiz?category=food','https://example.test');
  const dom=new JSDOM('<!doctype html><head></head><body><div id="root"></div></body>',{url:url.href,pretendToBeVisual:true});
  const {window}=dom,{document}=window;
  t.after(()=>dom.window.close());
  const requests=[],reloads=[];
  url.reload=()=>reloads.push(url.href);
  const fetch=async (path,options)=>{
    requests.push({path,...options});
    if(config.networkError)throw Error('offline');
    if(options.method==='HEAD')return {status:config.status??404};
    if(config.gate)await config.gate.promise;
    return {ok:!config.manifestError,json:async()=>({files:config.files||files})};
  };
  const storage=config.storage||window.sessionStorage, history={state:config.state||null};
  Function('window','document','location','history','performance','navigator','sessionStorage','fetch',config.script||script)(
    window,document,url,history,{getEntriesByType:()=>[{type:config.navigation||'navigate'}]},
    {onLine:config.online!==false},storage,fetch
  );
  function add(tag,src) {
    const node=document.createElement(tag);
    if(tag==='link'){node.rel='stylesheet';node.href=src;}else node.src=src;
    document.head.appendChild(node);
    return node;
  }
  const main=add('script',config.currentJS||oldJS);
  const fire=(event,node=window)=>node.dispatchEvent(new window.Event(event));
  const chunk=(request=lazyJS,name='ChunkLoadError')=>window.__onepickRouteAssetError({name,request},url.pathname);
  return {window,document,requests,reloads,storage,add,main,url,fire,chunk,history};
}

test('boot succeeds without checks, ignores all but hashed same-origin entry resources',async t=>{
  const s=site(t);
  s.fire('load',s.main);
  for(const arg of [['script',lazyJS],['link',lazyCSS],['script','https://ads.test'+oldJS],
    ['script','/static/initial-translations/ko.0123456789abcdef1234.js'],['img',oldJS],['script','/static/js/main.js'],
    ['script','/static/js/main.a1111111.js?ad'],['script','/static/css/main.a1111111.css']])
    s.fire('error',s.add(...arg));
  s.fire('error');
  s.window.__onepickRouteAssetError({name:'ChunkLoadError',request:lazyJS,type:'timeout'},s.url.pathname);
  s.chunk(lazyJS,'TypeError');s.chunk('https://ads.test'+lazyJS);s.chunk(oldJS);
  s.chunk('/static/initial-translations/en.abcdef12.js');
  s.fire('load');s.fire('error',s.main);
  await flush();
  assert.deepEqual(s.requests,[]);assert.deepEqual(s.reloads,[]);
});

test('a missing entry or route chunk reloads the exact URL once per target build in a tab',async t=>{
  for(const asset of [oldJS,oldCSS,lazyJS,lazyCSS]){
    const page='/ar/quiz?category=game&sort=popular';
    const s=site(t,{page});
    const fail=()=>asset===oldJS?s.fire('error',s.main):asset===oldCSS?s.fire('error',s.add('link',asset)):s.chunk(asset);
    fail();fail();await flush();fail();await flush();
    assert.deepEqual(s.requests.map(r=>[r.method||'GET',r.path]),[['HEAD',asset],['GET','/asset-manifest.json']]);
    assert(s.requests.every(r=>r.credentials==='omit'&&r.redirect==='error'&&r.cache==='no-cache'));
    assert.deepEqual(s.reloads,['https://example.test'+page]);
    assert.equal(s.storage.length,1);
    // A stale document may be served again. A different missing file from
    // the same target build must not cause a second refresh.
    const again=site(t,{storage:s.storage,page:'/ko/blog'});
    again.chunk('/static/js/759.d1234567.chunk.js');await flush();
    assert.deepEqual(again.reloads,[]);
    assert.equal(s.storage.length,1);
  }
});

test('one tab recovers A to B and B to C, even with a legacy flag, and cannot loop back to B',async t=>{
  const storage=site(t).storage;
  storage.setItem('onepick.asset-reload.v1','1');
  const third={...files,'main.js':'/static/js/main.c3333333.js'};
  for(const [currentJS,target,count] of [
    [oldJS,files,1], [oldJS,files,0], [files['main.js'],third,1],
    [files['main.js'],third,0], [third['main.js'],files,0]
  ]){
    const s=site(t,{storage,currentJS,files:target,status:410});
    s.chunk();await flush();
    assert.equal(s.reloads.length,count,currentJS+' to '+target['main.js']);
  }
  const separate=site(t);
  separate.chunk();await flush();
  assert.equal(separate.reloads.length,1);
});

test('a CSS-only deployment gets its own retry and JS and CSS share that retry',async t=>{
  const first=site(t);
  first.fire('error',first.main);await flush();
  assert.equal(first.reloads.length,1);
  const storage=first.storage;
  const next={...files,'main.css':'/static/css/main.c3333333.css'};
  for(const [target,count] of [[files,0],[next,1],[next,0]]){
    const s=site(t,{storage,files:target,currentJS:files['main.js']});
    s.fire('error',s.add('link',target===files?oldCSS:files['main.css']));await flush();
    assert.equal(s.reloads.length,count);
  }
  const stale=site(t,{storage,files:next});
  stale.fire('error',stale.main);await flush();
  assert.deepEqual(stale.reloads,[]);
});

test('network, same or malformed deployment, active play, history restoration, credentials and blocked storage stay put',async t=>{
  for(const page of ['/ko/match/x/16','/ko/result/x','/ko/quiz/x','/ko/tier-list/create','/ko/login','/ko/blog/write',
    '/auth/callback?code=secret','/ko/mytop9?edit=x','/ko/reset-password','/?access_token=a','/en#token','/ko/quiz?mine=1']){
    const s=site(t,{page});s.fire('error',s.main);s.chunk();await flush();
    assert.deepEqual(s.requests,[],page);
  }
  for(const config of [
    {online:false},{networkError:true},{status:503},{status:200},{manifestError:true},{files:{}},
    {files:{'main.js':oldJS}},{files:{...files,other:lazyJS}},
    {files:{'main.js':'https://unrelated.test'+files['main.js']}},
    {files:{...files,'main.css':'https://unrelated.test'+files['main.css']}},
    {files:{...files,'main.css':files['main.js']}},
    {navigation:'back_forward'},{state:{usr:{round:4}}},{state:{passwordRecovery:true}},
    {storage:{getItem(){throw Error('disabled');}}},{storage:{getItem(){},setItem(){throw Error('quota');}}},
    {storage:{getItem(){},setItem(){}}}
  ]){
    const s=site(t,config);s.chunk();await flush();assert.deepEqual(s.reloads,[]);
  }
});

test('router boot can initialize idx without cancelling CSS recovery, but a new history entry cancels it',async t=>{
  for (const state of [{idx:0},{idx:1,key:'changed'}]){
    const gate=Promise.withResolvers();
    const s=site(t,{gate});
    s.fire('error',s.add('link',oldCSS));
    await flush();
    s.history.state=state;
    gate.resolve();await flush();
    assert.equal(s.reloads.length,state.key?0:1);
  }
});

test('interaction or navigation during the deployment check cancels the reload',async t=>{
  for(const event of ['input','change','pointerdown','keydown','popstate','pagehide','new-url']){
    const gate=Promise.withResolvers();
    const s=site(t,{gate});
    s.chunk();await flush();assert.equal(s.requests.length,2);
    if(event==='new-url')s.url.pathname='/ko/match';else s.fire(event);
    gate.resolve();await flush();assert.deepEqual(s.reloads,[]);assert.equal(s.storage.length,0);
  }
});

test('React route boundary retries before first route commit only. Existing translated manual retry remains',async t=>{
  const s=site(t);
  Object.assign(global,{window:s.window,document:s.document,IS_REACT_ACT_ENVIRONMENT:true});
  const React=require('react'),{createElement:h,act}=React;
  const root=require('react-dom/client').createRoot(s.document.getElementById('root'));
  t.after(()=>act(()=>root.unmount()));
  const mod={exports:{}},location={pathname:'/ko/quiz',key:'active'};
  const deps={react:React,'./PublicRoutePreview':({children})=>children,
    'react-i18next':{useTranslation:()=>({t:key=>key==='retry'?'다시 시도':'안내'})},
    'react-router-dom':{useLocation:()=>location}};
  const {code}=require('@babel/core').transformFileSync('src/components/DeferredPageBoundary.js',{
    presets:['@babel/preset-react'],plugins:['@babel/plugin-transform-modules-commonjs'],babelrc:false,configFile:false
  });
  Function('require','module','exports',code)(name=>deps[name],mod,mod.exports);
  const Boundary=mod.exports.default;
  const broken=React.lazy(async()=>{throw Object.assign(Error('missing'),{name:'ChunkLoadError',request:lazyJS});});
  const render=child=>act(async()=>{root.render(h(Boundary,null,child));});
  t.mock.method(console,'error',()=>{});
  await render(h('div',null,'ready'));
  await render(h(broken));
  assert.equal(s.requests.length,0);
  assert.equal(s.document.querySelector('[role=alert] button').textContent,'다시 시도');
  location.pathname=s.url.pathname='/ko/blog';location.key='blog';
  await render(h('div',null,'blog'));
  location.pathname=s.url.pathname='/ko/quiz';location.key='new';
  await render(h(broken));await flush();
  assert.equal(s.reloads.length,1);
  assert.equal(s.document.querySelector('[role=alert] button').textContent,'다시 시도');
});
