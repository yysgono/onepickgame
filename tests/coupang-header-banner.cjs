const assert=require('node:assert/strict'),fs=require('fs'),babel=require('@babel/core'),{JSDOM}=require('jsdom');
const {visitorCountry:handler}=require('../affiliate-country.cjs');
for(const [header,expected] of [['KR','KR'],['US','US'],['JP','JP'],[undefined,null],['korea',null],[['KR','US'],null]]){
 const headers={};let data;handler({headers:{'x-vercel-ip-country':header}},{setHeader:(k,v)=>headers[k]=v,json:value=>data=value});assert.equal(data.country,expected);assert.equal(headers['Cache-Control'],'private, no-store');
 assert.equal(headers.Vary,'x-vercel-ip-country');
 assert.equal(headers['Vercel-CDN-Cache-Control'],expected?'public, s-maxage=1800':undefined);
}
const routing=JSON.parse(fs.readFileSync('vercel.json'));for(const path of ['/api/visitor-country','/api/visitor-country/']){
 const route=routing.routes.find(r=>r.src && !r.continue && new RegExp('^'+r.src).test(path));
 assert.equal(route?.dest,'/server.js');
}
// Never send one visitor's market through a shared HTML cache.
const {initialTranslationsMiddleware}=require('../initial-translations.cjs');
const originalVercel=process.env.VERCEL;
function html(country,cache='no-store',extra={},statusCode=200,method='GET',lang='ko'){
 const headers={'Cache-Control':cache,...extra};
 const res={statusCode,getHeader:k=>headers[k],send:body=>body};
 initialTranslationsMiddleware({method,path:'/'+lang+'/mytop9',headers:{'x-vercel-ip-country':country}},res,()=>{});
 return res.send('<html><head><link rel="canonical" href="/keep"></head><body>Keep me</body></html>');
}
process.env.VERCEL='1';
for(const lang of Object.keys(require('../src/ads/amazonBannerCopy.json'))){
 const shared=html('KR','public, s-maxage=300',{},200,'GET',lang);
 assert.equal(shared,html('JP','public, s-maxage=300',{},200,'GET',lang));
 for(const [country,market] of [['KR','kr'],['US','intl'],['DE','intl']]){
  const page=html(country,'no-store',{},200,'GET',lang);
  assert(page.includes(' data-affiliate-market="'+market+'"'));
  assert.equal(page.replace(' data-affiliate-market="'+market+'"',''),shared);
 }
}
for(const page of [html('KR',''),html('KR','private'),html('KR','no-store, public'),
 html('KR','no-store',{'CDN-Cache-Control':'public'}),html('KR','no-store',{'Vercel-CDN-Cache-Control':'s-maxage=1'}),
 html('KR','no-store',{},404),html('KR','no-store',{},200,'POST'),html('KR"'),html(null),html(['KR'])]){
 assert(!page.includes('data-affiliate-market'));
}
delete process.env.VERCEL;
assert(!html('KR').includes('data-affiliate-market'));
if(originalVercel!==undefined)process.env.VERCEL=originalVercel;

const dom=new JSDOM('<div id="root"></div>',{pretendToBeVisual:true,url:'https://www.onepickgame.com/en/mytop9'});
Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client');let listener,mobile=false,fetches=0;
window.matchMedia=()=>({get matches(){return mobile},addEventListener:(_event,fn)=>listener=fn,removeEventListener(){}});
const code=babel.transformSync(fs.readFileSync('src/ads/CoupangHeaderBanner.js','utf8'),{presets:[['@babel/preset-env',{targets:{node:'current'}}],'@babel/preset-react'],configFile:false,babelrc:false}).code;
function load(country,keepCache=false){
 if(!keepCache)window.sessionStorage.clear(); // Each fixture represents a different visitor.
 const m={exports:{}};new Function('require','module','exports',code)(key=>key==='react'?React:key==='../utils/engagedView'?require('../src/utils/engagedView'):key==='./amazonBannerCopy.json'?require('../src/ads/amazonBannerCopy.json'):{},m,m.exports);global.fetch=async()=>{fetches++;return{ok:true,json:async()=>({country})}};return m.exports;
}
// Execute only our bootstrap, without fetching the external SDK.
for(const mobileSize of [false,true]){
 const html=load('KR').bannerDocument(mobileSize);
 const ad=new JSDOM(html,{runScripts:'outside-only'});
 const bootstrap=ad.window.document.scripts[1].textContent;
 for(const sdk of [undefined,null,{}, {G:42}]){
  if(sdk===undefined)delete ad.window.PartnersCoupang;
  else ad.window.PartnersCoupang=sdk;
  assert.doesNotThrow(()=>ad.window.eval(bootstrap));
 }
 const calls=[];
 ad.window.PartnersCoupang={G:function(options){calls.push(options);}};
 ad.window.eval(bootstrap);
 assert.equal(calls.length,1);
 assert.equal(calls[0].width,mobileSize?'320':'728');
 assert.equal(calls[0].height,mobileSize?'100':'90');
 assert.equal(calls[0].trackingCode,'AF6207831');
 ad.window.close();
}
(async()=>{
 const root=createRoot(document.getElementById('root'));
 for(const country of ['US',null,'KR']){
  const mod=load(country);await act(async()=>root.render(React.createElement(mod.default,{key:String(country)})));
  const frame=document.querySelector('iframe');assert.equal(!!frame,country==='KR');
  if(country==='US'){const link=document.querySelector('.onepick-amazon-banner');assert(link);assert.equal(new URL(link.href).searchParams.get('tag'),'onepickgamegl-20');assert.equal(link.rel,'sponsored nofollow noopener noreferrer');assert(document.body.textContent.includes('As an Amazon Associate I earn from qualifying purchases.'));}
  if(!country)assert.equal(document.querySelector('.onepick-amazon-banner'),null);
  if(frame){assert.equal(frame.width,'728');assert.equal(frame.height,'90');assert.equal(document.querySelectorAll('iframe').length,1);assert(frame.srcdoc.includes('"trackingCode":"AF6207831"'));assert.equal((frame.srcdoc.match(/new PartnersCoupang.G/g)||[]).length,1);assert(document.querySelector('.onepick-affiliate-disclosure').textContent.includes('수수료'));
   mobile=true;await act(async()=>listener());assert.equal(document.querySelector('iframe').width,'320');assert.equal(document.querySelector('iframe').height,'100');assert.equal(document.querySelectorAll('iframe').length,1);
   const before=fetches;await mod.visitorCountry();await mod.visitorCountry();assert.equal(fetches,before);
  }
 }
 assert.equal(document.querySelectorAll('script[src*=coupang]').length,0,'script is isolated from parent DOM');
 for(const lang of Object.keys(require('../src/ads/amazonBannerCopy.json'))){const mod=load('JP');await act(async()=>root.render(React.createElement(mod.default,{lang,key:'locale-'+lang})));assert(document.querySelector('.onepick-amazon-banner'));assert.equal(document.querySelectorAll('iframe').length,0);assert(document.body.textContent.includes(require('../src/ads/amazonBannerCopy.json')[lang].cta));assert.equal(document.querySelector('.onepick-amazon-ad').dir,lang==='ar'?'rtl':'ltr');}
 const base=fetches;
 const render=async(mod,allowed=true)=>act(async()=>root.render(React.createElement(mod.default,{allowed})));
 const property=(obj,key,value)=>Object.defineProperty(obj,key,{configurable:true,value});
 const fire=async event=>act(async()=>{document.dispatchEvent(new window.Event(event));});
 const hints=document.documentElement.dataset;
 for(const market of ['intl','kr']){
  hints.affiliateMarket=market;
  await render(load(market==='kr'?'US':'KR',true));
  assert.equal(!!document.querySelector('iframe'),market==='kr');
  delete hints.affiliateMarket;
  await render(load(null,true)); // Follow-up page comes from a shared cache.
  assert(document.querySelector(market==='kr'?'iframe':'.onepick-amazon-banner'));
  assert.equal(fetches,base);
 }
 const stored='onepick-visitor-country-v1';
 window.sessionStorage.setItem(stored,JSON.stringify({market:'kr',at:Date.now()-1800001}));
 hints.affiliateMarket='unknown';
 property(document,'visibilityState','hidden');
 const cold=load('US',true);
 await render(cold);
 await fire('visibilitychange');
 property(document,'prerendering',true);
 property(document,'visibilityState','visible');
 await fire('visibilitychange');
 await render(cold,false);
 property(document,'prerendering',false);
 await fire('prerenderingchange');
 assert.equal(fetches,base,'no request after unmount or for hidden/prerendered pages');
 property(document,'prerendering',true);
 await render(cold);
 assert.equal(fetches,base);
 property(document,'prerendering',false);
 await fire('prerenderingchange');
 await fire('visibilitychange');
 assert.equal(fetches,base+1);
 assert(document.querySelector('.onepick-amazon-banner'));
 for(const ua of ['Googlebot/2.1','Yeti/1','bingbot/2','facebookexternalhit/1.1','HeadlessChrome/145','Mozilla/5.0']){
  property(window.navigator,'userAgent',ua);
  property(window.navigator,'webdriver',ua==='Mozilla/5.0');
  await render(load('KR'));
  assert(!document.querySelector('iframe,.onepick-amazon-banner'));
 }
 assert.equal(fetches,base+1,'no geolocation requests for automated clients');
 property(window.navigator,'webdriver',false);
 property(window.navigator,'userAgent','Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0.0.0 Safari/537.36');
 await render(load('KR'));
 assert(document.querySelector('iframe'));
 assert.equal(fetches,base+2,'ordinary desktop browsers keep the banner');
 await act(async()=>root.unmount());dom.window.close();console.log('PASS: Vercel country/no-store routing, KR-only ads regardless of language, unknown exclusion, overseas Amazon link and 20 localized banners, single responsive frame, disclosure and shared country request.');
})().catch(error=>{console.error(error);process.exitCode=1});
