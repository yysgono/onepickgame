const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {tierMakerMetadata} = require('../src/seo/tierMakerMetadata');
const {getListSeo} = require('../src/seo/listSeo');
const copy = require('../src/seo/tierMakerSeoCopy.json');
const origin = 'https://www.onepickgame.com';
const id = '00000000-0000-4000-8000-000000000001';
const shell = '<html><head><title>old</title><meta name="description" content="old"><link rel="canonical" href="/"></head><body><div id="root"></div><script src="/static/js/main.js"></script></body></html>';
require('../seo-template.cjs').loadSeoTemplate = async () => shell;
const route = require('../top-nine-template-routes.cjs');
const cup = {
  id, title:'여자 아이돌 이상형 월드컵', original_language:'ko',
  title_translations:{en:'K-pop idols'}, is_tier_preset:false,
  data:[{name:'하늘',image:'https://example.com/sky.png'}],
};
let handler;
const db = {from(table) {
  return {select(){return this;},eq(){return this;},is(){return this;},
    maybeSingle(){return {data:table==='worldcups'?cup:null};}};
}};
route({use(fn){handler=fn;}},db,origin);
async function request(extra={}) {
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},type(){return this;},
    status(code){this.code=code;return this;},send(html){this.html=html;}};
  await handler({path:'/server.js',query:{lang:'ko',seo:'tier-preset',id,from:'source-candidates',...extra}},res,()=>assert.fail());
  assert.equal(res.code,undefined);
  return res;
}
function check(html, expected, indexable) {
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  for(const selector of ['title','meta[name=description]','meta[name=robots]','link[rel=canonical]']) {
    assert.equal(doc.querySelectorAll(selector).length,1,selector);
  }
  assert.equal(doc.title,expected.title);
  assert.equal(doc.querySelector('meta[name=description]').content,expected.description);
  assert.equal(doc.querySelector('meta[property="og:title"]').content,expected.title);
  assert.equal(doc.querySelector('meta[name=robots]').content,indexable?'index,follow':'noindex,follow');
  assert.equal(doc.querySelector('link[rel=canonical]').href,origin+'/ko/tier-list/create/'+id);
  assert.equal(Boolean(doc.querySelector('link[hreflang]')),indexable);
  assert(doc.querySelector('script[src="/static/js/main.js"]'));
  dom.window.close();
}
(async()=>{
  const meta=tierMakerMetadata(cup,'ko');
  assert.equal(meta.title,'여자 아이돌 티어표 만들기 | 원픽게임');
  assert.match(meta.description,/하늘/);
  const source=await request();
  check(source.html,meta,false);
  assert.equal(source.headers['X-Robots-Tag'],'noindex,follow');
  assert.equal((await request({from:undefined})).html,source.html);
  assert.equal(tierMakerMetadata(cup,'en').title,'K-pop idols Tier List Maker | One Pick Game');
  assert.equal(new Set(Object.values(copy).map(x=>x.title)).size,20);
  for (const lang of Object.keys(copy)) {
    const mine=getListSeo('tier-list',lang,'?mine=1'),list=getListSeo('tier-list',lang);
    assert(!mine.indexable && list.indexable);
    assert.notEqual(mine.title,list.title);
    assert.notEqual(mine.description,list.description);
    assert(tierMakerMetadata(cup,lang).title.includes(lang==='en'?'K-pop idols':'여자 아이돌'));
  }
  cup.is_tier_preset=true;
  cup.tier_preset_title_translations={ko:'발로란트 무기 스킨 티어표 만들기'};
  const preset=tierMakerMetadata(cup,'ko');
  assert.equal(preset.title,'발로란트 무기 스킨 티어표 만들기 | 원픽게임');
  check(route.renderTemplateHtml(shell,origin,'ko',cup,'tier'),preset,true);
  const publicCup={...cup,category:'korea',data:[{name:'JIWOO (Hearts2Hearts)',image:'https://example.com/a.jpg'}]};
  assert.match(tierMakerMetadata(publicCup,'ko').description,/JIWOO \(Hearts2Hearts\)/);
  for(const lang of Object.keys(copy)){
    const dom=new JSDOM(route.renderTemplateHtml(shell,origin,lang,publicCup,'tier'));
    const doc=dom.window.document;
    const url=origin+'/'+lang+'/tier-list';
    const path=JSON.parse(doc.querySelector('article script[type="application/ld+json"]').textContent).itemListElement;
    assert.deepEqual(path.map(item=>item.item),[url,url+'?category=entertainment',url+'/create/'+id]);
    assert.deepEqual(path.map(item=>item.position),[1,2,3]);
    assert.equal(path[2].item,doc.querySelector('link[rel=canonical]').href);
    for(const entry of path.slice(0,2))assert.equal(doc.querySelector('nav a[href="'+entry.item+'"]').textContent,entry.name);
    assert.equal(doc.querySelectorAll('link[hreflang]').length,21);
    assert.equal(doc.querySelector('meta[property="og:image"]').content,publicCup.data[0].image);
    assert.equal(doc.querySelector('meta[name="twitter:image"]').content,publicCup.data[0].image);
    assert.equal(doc.querySelector('meta[name=description]').content,doc.querySelector('article p').textContent);
    dom.window.close();
    for(const extra of [{from:'source-candidates'},{edit:id},{clone:id}]){
      const r=await request({lang,from:undefined,...extra});
      assert.equal(r.headers['X-Robots-Tag'],'noindex,follow');
      assert(!r.html.includes('BreadcrumbList'));
    }
  }
  for(const [lang,caption] of Object.entries({es:'Creador de Tier List de K-Pop',ja:'女性アイドルTier表メーカー',ar:'إنشاء قائمة تصنيف الموسيقى',vi:'Tạo Bảng Xếp Hạng K-Pop',th:'K-Pop Kadın İdolleri Tier List Oluşturucu'})){
    const localized={...publicCup,tier_preset_title_translations:{[lang]:caption}};
    const expected=lang==='th'?'สร้างเทียร์ลิสต์ไอดอลหญิง K-Pop':caption;
    const dom=new JSDOM(route.renderTemplateHtml(shell,origin,lang,localized,'tier'));
    assert.equal(dom.window.document.title,expected+' | One Pick Game');
    assert.equal(dom.window.document.querySelector('h1').textContent,expected);
    assert.equal(localized.tier_preset_title_translations[lang],caption);
    dom.window.close();
  }
  const unsafePreset={...cup,tier_preset_title_translations:{ko:'</script><script>bad()</script>'},data:[{name:'test',image:'https://example.com/a.jpg?token=secret'}]};
  const nav=require('../src/seo/tierMakerMetadata').tierPresetNavigation(unsafePreset,'ko',origin);
  assert(!nav.json.includes('<'));
  assert.equal(nav.image,'/ogimg.png');
  assert.equal(nav.links.length,1);
  for(const extra of [{edit:id},{clone:id},{edit:''}]) {
    const response=await request(extra);
    assert.match(response.html,/noindex,follow/);
    assert(!response.html.includes('발로란트'));
  }
  cup.is_tier_preset=false;
  cup.title='한국 힙합 래퍼 티어표';
  assert.equal(tierMakerMetadata(cup,'ko').title,'한국 힙합 래퍼 티어표 만들기 | 원픽게임');
  cup.title='A & B </title><script>bad()</script>';
  const unsafe=await request();
  assert(!unsafe.html.includes('<script>bad()'));
  check(unsafe.html,tierMakerMetadata(cup,'ko'),false);
  console.log('PASS: maker, public preset, 20 locales, private lists, edit/clone, HTML escaping');
})().catch(e=>{console.error(e);process.exitCode=1;});
