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
  }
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
