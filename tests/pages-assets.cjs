'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {publish,inventory,sri,validate,marker} = require('../scripts/pages/assets.cjs');
const prepare = require('../scripts/pages/prepare.cjs');
const commit = '1'.repeat(40);
const cdn = 'https://test-opg.pages.dev';
const site = 'https://www.onepickgame.com';
const js = '/static/js/main.12deac3f.js';
const css = '/static/css/main.12345678.css';
const tr = '/static/initial-translations/ko.1234567890123456abcd.js';
const chunk = '/static/js/73.abcdefab.chunk.js';
const html = '<html><head><link rel="canonical" href="'+site+'/"></head><body>content</body></html>';
function setup(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'opg-assets-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file = name => path.join(root,name);
  const put = (name,contents) => {
    fs.mkdirSync(path.dirname(file(name)),{recursive:true});
    fs.writeFileSync(file(name),contents);
  };
  put('index.html',html);
  put('candidate-cache.js','// regular worker');
  for (const name of [js,css,tr,chunk,js+'.LICENSE.txt',js+'.map','/static/js/private.js',
    'robots.txt','sitemap.xml','.env','_worker.js']) put(name,'example');
  return {root,file};
}
test('static Pages build has an explicit allowlist and no app, maps, private files or functions',async t=>{
  const {root,file}=setup(t);
  const data=inventory(root,commit);
  assert.deepEqual(Object.keys(data.files).sort(),[js,css,tr,chunk,js+'.LICENSE.txt'].sort());
  const out=file('mirror');
  await publish(data,out,name=>fs.readFileSync(file(name)));
  assert.deepEqual(fs.readdirSync(out).sort(),['404.html','_headers',marker,'static'].sort());
  assert.equal(fs.existsSync(path.join(out,js+'.map')),false);
  assert.match(fs.readFileSync(path.join(out,'_headers'),'utf8'),/X-Robots-Tag: noindex/);
  for (const name of ['/static/js/../../.env','/api/visitor-country',js+'?x','https://example.org/x','/static/js/main.12345678.css']) {
    assert.throws(()=>validate({commit,files:{...data.files,[name]:sri('content')}}));
  }
});
test('corruption prevents publishing the complete directory', async t=>{
  const {root,file}=setup(t);
  const destination = file('rejected');
  await assert.rejects(publish(inventory(root,commit),destination,name=>name===tr?Buffer.from('wrong'):fs.readFileSync(file(name))),/Mismatched/);
  assert.equal(fs.existsSync(destination),false);
});
test('passive staging does not change HTML or worker, activation only accepts an exact Pages hostname', t=>{
  const {root,file}=setup(t);
  prepare(root,commit);
  assert.equal(fs.readFileSync(file('index.html'),'utf8'),html);
  assert.equal(fs.readFileSync(file('candidate-cache.js'),'utf8'),'// regular worker');
  assert.deepEqual(JSON.parse(fs.readFileSync(file(marker))),inventory(root,commit));
  for (const url of ['http://test.pages.dev','https://test.pages.dev.attacker.invalid',cdn+'/','https://example.com'])
    assert.throws(()=>prepare(root,commit,url));
});
function runWorker(t,respond) {
  const {root,file}=setup(t);
  prepare(root,commit,cdn);
  let listener;
  const requests=[];
  const scope={location:{origin:site},addEventListener(type,cb){ if(type==='fetch')listener=cb; }};
  const fetch = async (input,opts)=>{
    requests.push([input,opts]);
    return typeof input==='string' ? respond(input,opts) : new Response('origin');
  };
  vm.runInNewContext(fs.readFileSync(file('candidate-cache.js'),'utf8'),
    {self:scope,fetch,setTimeout,clearTimeout,AbortController,Response,Request});
  const request=(pathname,options={})=>{
    let result;
    listener({request:{method:'GET',cache:'default',headers:new Headers(),destination:'script',
      url:site+pathname, ...options},respondWith(p){result=p;}});
    return result;
  };
  return {requests,request};
}
test('API, HTML, credentialed headers, uploads, unversioned or old assets never use the mirror',t=>{
  const {requests,request}=runWorker(t,()=>assert.fail());
  for(const route of ['/ko/mytop9','/auth/callback','/api/worldcup-first','/robots.txt','/sitemap_index-v2.xml','/static/js/main.bbbbbbbb.js',js+'?x',js+'.map',js+'.LICENSE.txt'])
    assert.equal(request(route),undefined);
  for(const options of [{method:'POST'},{destination:'document'},{cache:'reload'},{integrity:'SRI'},
    {url:cdn+js},{headers:new Headers({authorization:'test'})},{headers:new Headers({range:'bytes=1-'})}])
    assert.equal(request(js,options),undefined);
  assert.equal(requests.length,0);
});
test('mirror is anonymous, integrity pinned and has no third-party response headers',async t=>{
  const {requests,request}=runWorker(t,name=>new Response('example',{headers:{
    'Content-Type':name.endsWith('.css')?'text/css':'text/javascript','set-cookie':'bad=1'}}));
  for(const name of [js,tr,chunk,css]){
    const response=await request(name,{destination:name===css?'style':'script'});
    assert.equal(await response.text(),'example');
    assert.equal(response.headers.has('set-cookie'),false);
    const [url,options]=requests.at(-1);
    assert.equal(url,cdn+name);
    assert.equal(options.integrity,sri('example'));
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.referrerPolicy,'no-referrer');
  }
});
test('bad MIME, missing, offline and integrity errors fall back and stop repeated failures',async t=>{
  for(const fail of [()=>new Response('HTML',{headers:{'content-type':'text/html'}}),
      ()=>new Response(null,{status:404}),()=>{throw new TypeError('network/integrity');}]){
    const {requests,request}=runWorker(t,fail);
    assert.equal(await (await request(js)).text(),'origin');
    assert.equal(request(chunk),undefined);
    assert.equal(requests.length,2);
    assert.equal(requests[1][0].url,site+js);
  }
});
test('long browser caching is restricted to fingerprinted static bundles',()=>{
  const routes = require('../vercel.json').routes.filter(r=>
    r.headers?.['Cache-Control']?.includes('immutable')).map(r=>new RegExp('^'+r.src));
  const immutable = name=>routes.some(pattern=>pattern.test(name));
  for (const name of [js,css,tr,chunk,'/static/css/2840.abcd1234.chunk.css']) assert.ok(immutable(name));
  for (const name of ['/','/robots.txt','/asset-manifest.json','/candidate-cache.js','/pages-assets-v1.json',
    '/static/js/main.js','/auth/callback','/ko/quiz','/ko/mytop9','/seo-shell.html','/api/game-searches',
    '/sitemap.xml',js+'.map',js+'.LICENSE.txt','/static/css/1.abcdefab.chunk.js']) assert.ok(!immutable(name));
});

test('only exact favicon and worker paths get bounded lifetimes, never immutable',()=>{
  const routes=require('../vercel.json').routes.filter(r=>r.headers?.['Cache-Control']);
  function cache(name) {
    return routes.filter(r=>new RegExp('^'+r.src).test(name))
      .map(r=>[r.continue,r.headers['Cache-Control']]);
  }
  for(const name of ['/favicon_512x512.png','/favicon.ico'])
    assert.deepEqual(cache(name),[[true,'public, max-age=604800']]);
  assert.deepEqual(cache('/candidate-cache.js'),[[true,'public, max-age=3600, must-revalidate']]);
  for(const name of ['/ko/favicon.ico','/candidate-cache.js.map','/candidate-cacheXjs',
    '/api/visitor-country','/favicon_512x512.png/other','/auth/callback','/ko/tier-list'])
    assert.deepEqual(cache(name),[]);
  assert.match(fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),/href="\/favicon_512x512\.png"/);
});

function workerBoot(t) {
  const {root,file}=setup(t);
  prepare(root,commit,cdn);
  const source=fs.readFileSync(file('index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const bundleStart=require('../src/utils/startCandidateWorker');
  return (client, document={}, host=site)=>{
    const window={location:new URL(host)};
    const context=vm.createContext({window,document,navigator:client?{serviceWorker:client}:{}});
    vm.runInContext(source,context);
    vm.runInContext('('+bundleStart.toString()+')()',context);
    return window.__opgWorkerStarting;
  };
}

test('shell and app install once, migrate once and reuse a working registration',async t=>{
  const boot=workerBoot(t);
  const scriptURL=site+'/candidate-cache.js';
  let current;
  const calls=[];
  const client={
    async getRegistration(scope){calls.push(scope);return current;},
    async register(url,options){
      calls.push([url,options.updateViaCache]);
      current={active:{scriptURL:url},updateViaCache:options.updateViaCache};
    }
  };
  for (const old of [undefined,'none','imports']) {
    current=old?{active:{scriptURL},updateViaCache:old}:undefined;
    calls.length=0;
    await boot(client);
    await boot(client);
    assert.deepEqual(calls,['/',[scriptURL,'all'],'/']);
  }
  for (current of [{active:{scriptURL}}, {active:{scriptURL:site+'/another.js'},updateViaCache:'none'},
    {active:{scriptURL},waiting:{scriptURL},updateViaCache:'none'}, {installing:{scriptURL}}]) {
    calls.length=0;
    await boot(client);
    assert.deepEqual(calls,['/']);
  }
});

test('hidden pages wait for visibility, unsupported and restricted clients safely fall back',async t=>{
  const boot=workerBoot(t);
  let checks=0;
  const client={async getRegistration(){checks++;throw new Error('disabled');}};
  assert.equal(boot(client,{},cdn),undefined);
  assert.equal(boot(null),undefined);
  let listener;
  const doc={
    visibilityState:'hidden',
    addEventListener(name,fn){if(name==='visibilitychange')listener=fn;},
    removeEventListener(name,fn){if(name==='visibilitychange' && listener===fn)listener=null;}
  };
  const pending=boot(client,doc);
  await Promise.resolve();
  listener();
  assert.equal(checks,0);
  doc.visibilityState='visible';
  listener();
  await pending;
  assert.equal(listener,null);
  assert.equal(checks,1);
});

test('only the two versioned graphics are mirrored; worker checks destination and type', t => {
  const {root,file}=setup(t);
  fs.mkdirSync(file('ui'));
  const logo='/ui/onepick-logo-v78.webp', badge='/ui/vs-badge-v78.webp';
  for (const item of [logo,badge,'/ui/upload.webp']) fs.writeFileSync(file(item),'picture');
  prepare(root,commit,cdn);
  const record=JSON.parse(fs.readFileSync(file(marker)));
  assert.equal(record.files[logo],sri('picture'));
  assert.equal(record.files[badge],sri('picture'));
  assert(!record.files['/ui/upload.webp']);
  let handler;
  const scope={location:{origin:site},addEventListener(type,fn){handler=fn;}};
  vm.runInNewContext(fs.readFileSync(file('candidate-cache.js'),'utf8'),{
    self:scope, Request, Response, setTimeout, clearTimeout, AbortController,
    fetch: (url,options) => {
      if(typeof url!=='string')return new Response('fallback');
      assert.equal(options.credentials,'omit');
      assert.equal(options.integrity,sri('picture'));
      return new Response('picture',{headers:{'Content-Type':url.endsWith(logo)?'image/webp':'text/html'}});
    }
  });
  const load=(name,destination='image')=>{
    let result;
    handler({request:{url:site+name,method:'GET',destination,cache:'default',headers:new Headers()},
      respondWith(promise){result=promise;}});
    return result;
  };
  assert.equal(load(logo,'script'),undefined);
  assert.equal(load(logo+'?v=0'),undefined);
  assert.equal(load('/ui/upload.webp'),undefined);
  return Promise.all([load(logo),load(badge)]).then(async ([a,b])=>{
    assert.equal(await a.text(),'picture');
    assert.equal(await b.text(),'fallback');
  });
});

test('entry has pinned production files, per-language translation and unchanged canonical',t=>{
  const {root,file}=setup(t);
  const {injectInitialTranslations}=require('../initial-translations.cjs');
  const {translationAsset,languages}=require('../translation-assets.cjs');
  const tags='<script defer="defer" src="'+js+'"></script><link href="'+css+'" rel="stylesheet">';
  fs.writeFileSync(file('index.html'),html.replace('</head>',tags+'</head>'));
  prepare(root,commit,cdn);
  const page=fs.readFileSync(file('index.html'),'utf8');
  assert(page.includes('id="opg-pages-entry"'));
  assert(!page.includes('<script defer="defer"'));
  assert(page.includes(JSON.stringify([js,sri('example')])));
  assert(page.includes(JSON.stringify([css,sri('example')])));
  assert.equal(injectInitialTranslations(page,'en'),page);
  for(const lang of languages){
    const result=injectInitialTranslations(page,lang),asset=translationAsset(lang);
    assert(result.includes('data-translation="'+asset.url+'" data-hash="'+sri(asset.source)+'"'));
    assert(result.includes('<link rel="canonical" href="'+site+'/">'));
    assert.equal(injectInitialTranslations(result,lang),result);
  }
});

test('a worker change prompts at most one early check on the same scope',async()=>{
  const boot=require('../src/utils/startCandidateWorker');
  let checks=0, value;
  const current={active:{scriptURL:site+'/candidate-cache.js'},updateViaCache:'all',update:async()=>{checks++;}};
  const localStorage={getItem:()=>value,setItem:(_,v)=>{value=v;}};
  for(const version of ['A','A','B','B']) {
    const window={location:new URL(site),localStorage};
    const navigator={serviceWorker:{getRegistration:async()=>current}};
    vm.runInNewContext('('+boot.toString()+')("'+version+'")',{window,navigator,document:{}});
    await window.__opgWorkerStarting;
  }
  assert.equal(checks,1);
  assert.equal(value,'B');
});
