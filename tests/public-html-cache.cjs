'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const cache = require('../public-html-cache.cjs');
const { initialTranslationsMiddleware } = require('../initial-translations.cjs');
const langs = Object.keys(require('../src/components/topNine/copy.json'));
const id = '00000000-0000-4000-8000-000000000001';
const work = '00000000-0000-4000-8000-000000000002';
const origin = 'https://www.onepickgame.com';
const shell = '<html><head></head><body><div id="root"></div></body></html>';
require('../seo-template.cjs').loadSeoTemplate = async () => shell;
const discovery = require('../src/seo/templateDiscovery');
const routes = require('../top-nine-template-routes.cjs');

function response() {
  const headers = {};
  return { headers, statusCode:200, getHeader:k=>headers[k], setHeader:(k,v)=>{headers[k]=v;},
    status(n){this.statusCode=n;return this;}, type(){return this;},
    send(body){this.body=body;}, end(){this.ended=true;} };
}

test('only eligible public HTML is reusable, with no country or editor state', async t => {
  const old = process.env.VERCEL;
  process.env.VERCEL = '1';
  t.after(()=>{ if (old===undefined) delete process.env.VERCEL; else process.env.VERCEL=old; });
  const group = {source:{href:'/ko/select-round/'+id,label:'Fixture',images:[]},
    works:[{href:'/ko/tier-list/'+work,label:'Work'}],templates:[]};
  const cup = {id, title:'Fruit', original_language:'en', category:'food', is_tier_preset:true,
    data:[{name:'Apple',image:'https://example.org/apple.jpg'}]};
  let available = true, enabled = true, failed = false, partial = false;
  t.mock.method(discovery,'load',async()=>partial?null:group);
  const db = {from(){return {select(){return this;},eq(){return this;},is(){return this;},
    maybeSingle(){return {error:failed, data:available?{...cup,settings:{enabled},intro:{candidate_sources:[]}}:null};}};}};
  async function render(lang, kind, market, active=true, extra={},headers={}){
    const seo=kind==='tier'?'tier-preset':'top-nine-template';
    const path='/'+lang+'/'+(kind==='tier'?'tier-list/create':'mytop9/templates')+'/'+id;
    const req={method:'GET',path:'/server.js',query:{seo,lang,id,...extra},headers:{'x-vercel-ip-country':market,...headers}};
    const res=response();
    initialTranslationsMiddleware(req,res,()=>{});
    let handler;
    routes({use(f){handler=f;}},db,origin,db,undefined,undefined,active);
    await handler(req,res,()=>assert.fail('route missed'));
    return {res,path};
  }
  for (const lang of langs) for(const kind of ['tier','nine']){
    const {res,path}=await render(lang,kind,'KR');
    assert.equal(res.statusCode,200);
    assert.equal(res.headers['Cache-Control'],'public, max-age=0');
    assert.equal(res.headers['Vercel-CDN-Cache-Control'],'public, s-maxage=3600');
    assert.equal(res.headers['Vercel-Cache-Tag'],'opg-item-'+id+',opg-item-'+work);
    assert(!res.body.includes('data-affiliate-market'));
    assert.ok((await render(lang,kind,'US')).res.body===res.body);
    const before=(await render(lang,kind,'KR',false)).res;
    assert.ok(before.body.replace(' data-affiliate-market="kr"','')===res.body);
    const dom=new JSDOM(res.body),d=dom.window.document;
    assert.equal(d.querySelector('link[rel=canonical]').href,origin+path);
    assert.equal(d.querySelectorAll('link[hreflang]').length,21);
    assert.equal(d.querySelector('meta[name=robots]').content,'index,follow');
    assert.equal(d.querySelectorAll('h1').length,1);
    assert.equal(JSON.parse(d.querySelector('script[type="application/ld+json"]').textContent)['@type'],'BreadcrumbList');
    assert(d.title && d.querySelector('meta[name=description]').content);
    dom.window.close();
  }
  const bypass=async(kind,params={},headers={},code=200)=>{
    const {res}=await render('ko',kind,'KR',true,params,headers);
    assert.equal(res.statusCode,code);
    assert.equal(res.headers['Cache-Control'],'no-store');
    assert(!res.headers['Vercel-CDN-Cache-Control'] && !res.headers['Vercel-Cache-Tag']);
  };
  for(const kind of ['tier','nine']){
    for(const extra of [{edit:''},{clone:'1'},{from:'source-candidates'},{preview:'1'}])await bypass(kind,extra);
    await bypass(kind,{}, {authorization:'test'}); await bypass(kind,{}, {cookie:'session=test'});
    const plain = (await render('ko',kind,'KR')).res;
    for (const cookie of ['_ga=a; _ga_XYZ123=b; _gid=c', '__gads=x; __gpi=y; __eoi=z; FCNEC=ok', 'wcs_bt=a; _gcl_au=b']) {
      const cached = (await render('ko',kind,'US',true,{utm_source:'naver',utm_medium:'social'},{cookie})).res;
      assert.equal(cached.headers['Vercel-CDN-Cache-Control'],'public, s-maxage=3600');
      assert.equal(cached.body,plain.body);
    }
    for (const cookie of ['_ga=x; session=abc','unknown=value','_ga_extra_session=x','_ga=a; bad',
                          'sb-example-auth-token.0=abc; __gpi=ok', 'auth=abc; _gid=x']) {
      await bypass(kind,{}, {cookie});
    }
    for (const params of [{gclid:'click'},{utm_term:['one','two']},{utm_campaign:'a'.repeat(129)},
                          {token:'secret'},{mine:'1'},{utm_medium:'social',edit:'1'}]) await bypass(kind,params);
    partial=true;await bypass(kind);partial=false;
    available=false;await bypass(kind,{}, {},404);available=true;
    failed=true;await bypass(kind,{}, {},503);failed=false;
  }
  enabled=false;await bypass('nine');
  cup.is_tier_preset=false;await bypass('tier');
});

test('GET and HEAD use one 308 only for the Korean home alias and preserve bot exclusions',()=>{
  const rules=require('../vercel.json').routes;
  const match=(path,ua,method)=>rules.find(r=>r.src && !r.continue && new RegExp('^'+r.src+'$').test(path) &&
    (!r.methods||r.methods.includes(method)) && (!r.has || r.has.every(c=>c.key==='user-agent' && new RegExp('^'+c.value+'$').test(ua))));
  for(const method of ['GET','HEAD']) {
    for(const ua of ['Mozilla/5.0','Googlebot/2.1','Yeti/1.1','bingbot/2.0']){
      for(const alias of ['/ko','/ko/']){
        const route=match(alias,ua,method);
        assert.equal(route.status,308);
        assert.equal(route.headers.Location,'/');
        assert.equal(route.dest,undefined);
      }
      assert.equal(match('/',ua,method).dest,'/server.js?seo=home&lang=ko');
      for(const lang of langs)for(const slug of ['ideal-type-world-cup','quiz','tier-list','mytop9','tier-list/create/'+id,'mytop9/templates/'+id]){
        assert.match(match('/'+lang+'/'+slug,ua,method).dest,/^\/server\.js\?seo=(?!spa)/);
      }
    }
    assert.equal(match('/ko','AhrefsBot/7.0',method).status,403);
  }
});

test('public detail freshness increases without increasing the maximum lifetime',()=>{
  const req={method:'GET',query:{seo:'worldcup',id,lang:'en'}},res=response();
  cache.detail(req,res,true,id,work);
  assert.equal(res.headers['Vercel-CDN-Cache-Control'],'public, s-maxage=1800, stale-while-revalidate=1800');
  assert.equal(res.headers['Vercel-Cache-Tag'],'opg-item-'+id+',opg-item-'+work);
  for(const extra of [{method:'POST'},{headers:{authorization:'sample'}},{query:{edit:'1'}}]){
    const r=response();cache.detail({...req,...extra},r,true,id);
    assert(!r.headers['Vercel-Cache-Tag']);
    assert.match(r.headers['Cache-Control'],/no-store/);
  }
});

test('only ranked items get one hour, and expired rankings fall back without a new query',()=>{
  const now=Date.now();
  cache.rememberPopular({groups:[
    {kind:'worldcup',rows:[{href:'/ko/select-round/'+id}]},
    {kind:'tier',rows:[{href:'/en/tier-list/'+work}]}
  ]},now);
  function policy(seo,key,time=now,headers={cookie:'_ga=a'},responseHeaders={}){
    const res=response(); Object.assign(res.headers,responseHeaders);
    cache.detail({method:'GET',headers,query:{lang:'ja',seo,id:key}},res,true,key,null,time);
    return res.headers;
  }
  for(const [seo,key,other] of [['worldcup',id,work],['tier-list',work,id]]){
    const hot=policy(seo,key);
    assert.equal(hot['Vercel-CDN-Cache-Control'],'public, s-maxage=3600');
    assert.equal(hot['Vercel-Cache-Tag'],'opg-item-'+key);
    assert.match(policy(seo,other)['Vercel-CDN-Cache-Control'],/s-maxage=1800/);
    assert.match(policy(seo,key,now+1800000)['Vercel-CDN-Cache-Control'],/s-maxage=1800/);
    for (const h of [policy(seo,key,now,{cookie:'sid=x'}), policy(seo,key,now,{}, {'Set-Cookie':'test'}),
                    policy(seo,key,now,{}, {'X-Robots-Tag':'noindex'})]) {
      assert.match(h['Cache-Control'],/no-store/);
      assert(!h['Vercel-CDN-Cache-Control']);
    }
  }
});

test('preset search links reuse the canonical address without breaking candidate import',async()=>{
  const {tierSourceHref,loadTierSourcePage}=require('../src/utils/tierSourcePage');
  for (const lang of langs) {
    const path='/'+lang+'/tier-list/create/'+id;
    assert.equal(tierSourceHref(lang,{id,is_tier_preset:true},true),path);
    assert.equal(tierSourceHref(lang,{id},false),path);
    for (const flag of [undefined,false]) {
      assert.equal(tierSourceHref(lang,{id,is_tier_preset:flag},true),path+'?from=worldcup-search');
    }
  }
  const db={rpc(){return {
    select(fields){assert(fields.split(',').includes('is_tier_preset'));return this;},
    range(){return {data:[]};}
  };}};
  await loadTierSourcePage(db,{filter:'fruit',term:'fruit'});
});

test('only public boards with complete titles share HTML and purge tags across locales',async t=>{
  const old=process.env.VERCEL;process.env.VERCEL='1';
  t.after(()=>{if(old===undefined)delete process.env.VERCEL;else process.env.VERCEL=old;});
  const boardRoute=require('../top-nine-board-routes.cjs');
  const slots=Array.from({length:9},(_,i)=>({id:'f'+i,name:'Fruit '+i,src:'https://example.org/fruit.jpg'}));
  const row={id:work,slots,title:'Fruit',title_is_custom:true,show_names:true,source_worldcup_ids:[id]};
  let mode='listed',title='Fruit',handler;
  const db={from(table){
    assert.equal(table,'top_nine_public_boards');
    return {select(){return this;},eq(){return this;},maybeSingle(){
      if(mode==='failed')return {error:Error('unavailable')};
      return {data:['missing','link'].includes(mode)?null:row};
    }};
  }};
  const from=db.from;
  db.from=table=>table!=='worldcups'?from(table):{
    select(){return this;},in(){return this;},is(){return {data:mode==='partial'?[]:[{id,title,settings:null}]};}
  };
  const fallback={rpc(){return {data:mode==='link'?{title:'Link only',slots,names:true}:null};}};
  boardRoute({use(f){handler=f;}},fallback,origin,db,true);
  async function request(lang='ko',headers={},params={}){
    const req={path:'/server.js',method:'GET',headers,query:{seo:'top-nine-board',id:work,lang,...params}};
    const res=response();
    initialTranslationsMiddleware(req,res,()=>{});
    await handler(req,res,()=>assert.fail('route missed'));
    return res;
  }
  for(const lang of langs){
    const a=await request(lang,{cookie:'_ga=abc','x-vercel-ip-country':'KR'});
    const b=await request(lang,{'x-vercel-ip-country':'US'});
    assert.equal(a.statusCode,200);
    assert.equal(a.body,b.body);
    assert(!a.body.includes('data-affiliate-market'));
    assert.equal(a.headers['Vercel-CDN-Cache-Control'],'public, s-maxage=600');
    assert.equal(a.headers['Vercel-Cache-Tag'],'opg-item-'+work+',opg-item-'+id);
    const dom=new JSDOM(a.body),doc=dom.window.document;
    assert.equal(doc.querySelector('link[rel=canonical]').href,origin+'/'+lang+'/mytop9/'+work);
    assert.equal(doc.querySelectorAll('link[hreflang]').length,21);
    assert.equal(doc.querySelector('meta[name=robots]').content,'index,follow');
    assert.equal(doc.querySelectorAll('h1').length,1);
    assert.equal(JSON.parse(doc.querySelector('#top-nine-board-data').textContent).board.id,work);
    dom.window.close();
  }
  const checkPrivate=(res,status=200)=>{
    assert.equal(res.statusCode,status);
    assert.match(res.headers['Cache-Control'],/no-store/);
    assert(!res.headers['Vercel-Cache-Tag'] && !res.headers['Vercel-CDN-Cache-Control']);
  };
  for (const headers of [{authorization:'test'},{cookie:'_ga=ok; session=test'}]) checkPrivate(await request('en',headers));
  for (const query of [{edit:'true'},{mine:'1'},{clone:'test'},{preview:'1'}]) checkPrivate(await request('ko',{},query));
  title='Updated title';
  assert((await request()).body.includes('Updated title'));
  const original=slots[0].src;
  for(const src of ['blob:private','https://example.org/sign/photo','https://example.org/photo?token=temporary']) {
    slots[0].src=src;
    checkPrivate(await request());
  }
  slots[0].src=original;
  mode='partial';checkPrivate(await request());
  mode='missing';checkPrivate(await request(),404);
  mode='failed';checkPrivate(await request(),503);
  mode='link';
  const unlisted=await request();
  checkPrivate(unlisted);
  assert.match(unlisted.headers['X-Robots-Tag'],/noindex/);
  assert(!unlisted.body.includes('top-nine-board-data'));
});

test('expiry accepts only server-issued one-time work and never trusts incoming tags',async()=>{
  const removed=[];let data=[id,id,work],error=null;
  const admin={rpc:async(name,{p_ticket})=>{
    assert.equal(name,'take_public_html_expiry');assert.equal(p_ticket,work);
    const result={data,error};data=[];return result;
  }};
  const handle=cache.expiryHandler(admin,async(tags,options)=>removed.push({tags,options}));
  async function request(body, handler=handle){
    const res=response();await handler({body},res);
    assert(res.ended && res.headers['Cache-Control'].includes('no-store'));
    return res.statusCode;
  }
  assert.equal(await request({ticket:'wrong'}),404);
  assert.equal(await request({ticket:work,tags:['*']}),404);
  assert.equal(await request({ticket:work}),204);
  assert.deepEqual(removed,[{tags:['opg-item-'+id,'opg-item-'+work],options:{revalidationDeadlineSeconds:0}}]);
  assert.equal(await request({ticket:work}),404);
  data=['*']; assert.equal(await request({ticket:work}),503);
  data=[id];assert.equal(await request({ticket:work},cache.expiryHandler(admin,async()=>{throw Error('offline');})),503);
  error='offline';assert.equal(await request({ticket:work}),503);
  assert.equal(removed.length,1);
});

test('account, administration and editing URLs never opt into shared caching',async t=>{
  const app=require('express')();
  const db={from(){throw Error('Private pages must not fetch content');}};
  require('../community-seo-routes.cjs')(app,db,origin);
  require('../tier-maker-routes.cjs')(app,origin);
  require('../category-routes.cjs')(app,db,origin);
  const server=app.listen(0,'127.0.0.1');
  await require('node:events').once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const routes=require('../vercel.json').routes;
  for(const lang of langs)for(const slug of ['login','signup','admin','admin-stats','my-worldcups',
      'edit-worldcup/'+id,'tier-list/create?edit='+work,'tier-list/create?clone='+work]){
    const [path,params]=('/'+lang+'/'+slug).split('?');
    const rule=routes.find(r=>r.dest && new RegExp('^'+r.src+'$').test(path));
    assert(rule,path);
    const target=path.replace(new RegExp('^'+rule.src+'$'),rule.dest);
    const r=await fetch(base+target+(params?'&'+params:''),{headers:{cookie:'_ga=ok'}});
    assert.equal(r.status,200,path);
    assert.match(r.headers.get('cache-control'),/no-store/,path);
    assert.match(r.headers.get('x-robots-tag'),/noindex/,path);
    assert.equal(r.headers.get('vercel-cdn-cache-control'),null);
    await r.text();
  }
});
