// Covers tier templates and My Top 9. The first 24 ranked links include the rail, never skip it.
const assert=require('node:assert/strict'),fs=require('node:fs'),babel=require('@babel/core');
const {JSDOM}=require('jsdom');
const {windowFor,sorts,slug}=require('../src/components/catalog/order');
const {createDirectory}=require('../template-directory.cjs');
const dom=new JSDOM('<div id="root"></div>',{url:'https://www.onepickgame.com/ko/tier-list'});
Object.assign(global,{window:dom.window,document:dom.window.document,sessionStorage:dom.window.sessionStorage,IS_REACT_ACT_ENVIRONMENT:true});
const React=require('react'),{act,createElement:h}=React,{createRoot}=require('react-dom/client');
const {MemoryRouter}=require('react-router-dom');
const filename='src/components/catalog/TemplateDirectory.js';
const {code}=babel.transformFileSync(filename,{presets:[['@babel/preset-env',{targets:{node:'current'}}],'@babel/preset-react'],babelrc:false,configFile:false});
const imp=require('node:module').createRequire(require('path').resolve(filename));
const component={exports:{}};
new Function('require','module','exports',code)(name=>name.endsWith('.css')?{}:name==='../MediaRenderer'?()=>null:imp(name),component,component.exports);
const {useDirectory,TemplateDirectory,Highlights}=component.exports;
const id=i=>'caef0b12-abab-4ddd-8012-'+String(i).padStart(12,'0');
const input=Array.from({length:100},(_,i)=>({id:id(i),group:'g'+(i<44?0:i%5),order:i,added:i,views:100-i,mature:i===0}));
assert.deepEqual(sorts,['popular','latest']);
const cases=[{views:3,added:10,clones:10000},{views:10,added:3},{views:0,added:80},{views:10,added:22}].map((row,i)=>({...row,order:i,group:'g',id:id(i)}));
assert.deepEqual(windowFor([...cases].reverse(),'all',1).templates.map(r=>r.order),[1,3,0,2]);
assert.deepEqual(windowFor(cases,'g',1,'latest').templates.map(r=>r.order),[2,3,0,1]);
assert.deepEqual(windowFor(input.map(row=>({...row,views:0})),'all',1).highlights,[]);
for(const scored of [0,1,8,12]){
 const sparse=input.map((r,i)=>({...r,views:i<scored?r.views:0}));
 const first=windowFor(sparse,'all',1);
 assert.equal(first.templates.length,24);
 assert.deepEqual(first.templates.concat(windowFor(sparse,'all',2).templates),sparse.slice(0,36));
 assert(first.highlights.every(row=>row.views>0&&!row.mature));
}
assert.deepEqual(windowFor(input,'all',1).highlights,input.slice(1,13));
for(const labels of Object.values(require('../src/components/catalog/labels.json'))){
 assert(labels.popular && labels.latest && labels.tier && labels.nine && labels.hotTier && labels.hotNine);
}
assert.deepEqual(windowFor(input,'all',1),windowFor(input,'all',1,'popular'));
assert.equal(windowFor(input,'all',9).redirectPage,8);
assert.equal(windowFor(input,'all',10).redirectPage,undefined);
assert.equal(windowFor(input,'all',9,'latest').redirectPage,undefined);
assert.deepEqual(windowFor(input,'g0',1).templates,input.filter(x=>x.group==='g0').slice(0,12));
assert.equal(windowFor(input,'g0',1).highlights.length,0);
for(const sorted of sorts)for(const count of [0,1,6,11,12,13,24,25,58,100]){
 const links=[],pinned=[],s=input.slice(0,count);
 let page=0;
 for(;;){
  const r=windowFor(s,'all',++page,sorted);
  if(page===1){
   pinned.push(...r.highlights);
   assert(!r.highlights.some(t=>t.mature));
   assert(r.highlights.every(t=>r.templates.includes(t)));
   // The highest totals win even when all twelve come from one category.
   if(sorted==='popular')assert.deepEqual(r.highlights,s.filter(t=>!t.mature).slice(0,Math.max(0,Math.min(12,count-12))));
  }
  if(page>1)assert.equal(r.highlights.length,0);
  assert(r.templates.length<=12+r.highlights.length);links.push(...r.templates);
  if(!r.hasNext)break;
  assert(page<12);
 }
 assert.equal(new Set([...pinned,...links]).size,count);
 assert.equal(links.length,count);
 if(sorted==='latest'&&count)assert.equal(links[0],s.at(-1));
 if(sorted==='popular')assert.deepEqual(links,s);
}
// Simulate the two reported grids: one card excluded from the rail but not the list.
for(const position of [5,11]){
 const rows=input.map((x,i)=>({...x,mature:i===position}));
 const first=windowFor(rows,'all',1);
 assert.deepEqual(first.templates,rows.slice(0,24));
 assert.equal(first.templates[position],rows[position]);
 assert(!first.highlights.includes(rows[position]));
 assert.equal(first.highlights[0],rows[0]);
 assert.deepEqual(windowFor(rows,'all',2).templates,rows.slice(24,36));
}
assert.equal(slug('tier','animation',2),'tier-list?category=animation&page=2');
assert.equal(slug('nine','all',1),'mytop9');
const shared=input.map((r,i)=>({id:r.id,title:'Test '+i,category:['game','sports','anime_manga','food','music'][i%5]}));
let reads=0,rankReads=0,fail=false;
const client={from(name){
 const rows=name==='worldcup_tier_preset_cards'?shared:[];
 return {select(cols){assert(!cols.split(',').includes('data'));return this;},order(){return this;},range(a,b){reads++;return {data:rows.slice(a,b+1)};}};
},rpc(name,opt){assert.equal(name,'search_top_nine_sources');return {data:shared.slice(0,58).slice(opt.p_offset,opt.p_offset+30)};}};
// Both games' leaders come after the default API row cap.
const scores=[
 ...Array.from({length:1300},(_,i)=>({kind:'nine',source:id(1000+i),added:'2020-01-01',score:0})),
 ...['tier','nine'].flatMap(kind=>input.map(r=>({kind,source:r.id,added:new Date(2025,0,r.order+1).toISOString(),score:String(kind==='nine'?r.order+1:r.views)})))
];
const admin={rpc(name){
 rankReads++;
 assert.equal(name,'opg_template_scores_json_v2');
 return {data:{count:scores.length,items:scores}};
}};
const dir=createDirectory(client,admin);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
let requests=0;
global.fetch=async url=>{
 assert(url.startsWith('/api/template-directory?'));
 requests++;
 const {kind,lang,category,page,sort}=Object.fromEntries(new URL(url,'https://test.invalid').searchParams);
 if(fail)return {ok:false};
 const reply=await dir.list(kind,lang,category,Number(page),sort);
 assert(!JSON.stringify(reply).includes('title_translations'));
 return {ok:true,json:async()=>reply};
};
function Test({kind,lang}){
 const d=useDirectory(kind,lang,'all',1,true);
 return h('div',null,h(Highlights,{d}),h(TemplateDirectory,{d}));
}
const get=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
async function press(node){await act(async()=>{node.click();await tick();});}
async function scenario(kind,lang,width,size){
 const total=kind==='tier'?100:58;
 window.matchMedia=q=>({matches:width<=Number(q.match(/(\d+)px/)[1])});
 const initialRequests=requests;
 const payload=document.createElement('script');
 if(kind==='tier'){
  payload.type='application/json';
  payload.id='opg-template-data';
  payload.textContent=JSON.stringify(await dir.list(kind,lang));
  document.body.appendChild(payload);
 }
 const root=createRoot(get('#root'));
 await act(async()=>{root.render(h(MemoryRouter,{future:{v7_startTransition:true,v7_relativeSplatPath:true}},h(Test,{kind,lang})));await tick();});
 payload.remove();
 assert.equal(requests-initialRequests,kind==='tier'?0:1);
 const grid=()=>all('.opg-grid .opg-card');
 assert.equal(grid().length,size);
 assert.equal(all('.opg-hot .opg-card').length,12);
 const titles=()=>grid().map(a=>a.title);
 if(kind==='nine')assert.equal(get('.opg-hot a').title,'Test 57');
 else assert.equal(grid()[0].href,get('.opg-hot a').href);
 assert.equal(all('.opg-grid a').length,24);
 assert.equal(all('.opg-grid a[hidden]').length,24-size);
 assert(!get('.opg-grid a[hidden] .opg-art'));
 assert.equal(get('a[rel=next]').getAttribute('href'),'/'+lang+'/'+slug(kind,'all',2));
 const tabs=all('.opg-tabs button');
 assert.equal(tabs.length,kind==='nine'?3:2);
 if(kind==='nine')assert.equal(tabs[0].textContent,require('../src/components/catalog/labels.json')[lang].recommended);
 if(lang==='ko')assert.deepEqual(tabs.map(el=>el.textContent),kind==='nine'?['추천순','인기순','최신순']:['인기순','최신순']);
 assert.equal(tabs[0].getAttribute('aria-pressed'),'true');
 const pinned=all('.opg-hot a').map(a=>a.title);
 const remaining=Array.from({length:total},(_,i)=>'Test '+i);
 assert.deepEqual(titles(),remaining.slice(0,size));
 if(kind==='nine'){
  await press(tabs[1]);
  assert.equal(titles()[0],'Test 57');
  assert.deepEqual(all('.opg-hot a').map(a=>a.title),pinned);
 }
 await press(tabs.at(-1));
 assert.equal(tabs.at(-1).getAttribute('aria-pressed'),'true');
 assert.equal(titles()[0],'Test '+(total-1));
 assert.equal(grid().length,size);
 assert(!get('a[rel=next]'));
 const before=requests;
 await press(tabs[0]);
 assert.deepEqual(titles(),remaining.slice(0,size));
 assert.equal(requests,before);
 for(let old=size;old+size<=24;old+=size){
  await press(get('.opg-controls a'));
  assert.equal(requests,before);
  assert.deepEqual(titles(),remaining.slice(0,old+size));
 }
 assert.equal(all('.opg-grid a[hidden]').length,24%size);
 fail=true;await press(get('.opg-controls a'));fail=false;
 assert.equal(grid().length,24);
 assert(get('.opg-controls a'));
 for(let old=24-(24%size);old<remaining.length;old+=size){
  await press(get('.opg-controls :is(button,a)'));
  assert.equal(grid().length,Math.min(old+size,remaining.length));
 }
 assert.deepEqual(titles(),remaining);
 assert.equal(new Set(titles()).size,total);
 assert.deepEqual(all('.opg-hot a').map(a=>a.title),pinned);
 await press(tabs.at(-1));
 for(let old=size;old<total;old+=size)await press(get('.opg-controls button'));
 assert.deepEqual(titles(),Array.from({length:total},(_,i)=>'Test '+(total-1-i)));
 assert(!get('.opg-controls a,.opg-controls button'));
 await act(async()=>root.unmount());
 console.log('PASS',kind,lang,size,total);
}
(async()=>{
 for(const kind of ['tier','nine']){
  await scenario(kind,'ko',1440,24);
  await scenario(kind,'en',1100,16);
  await scenario(kind,'ar',700,8);
 }
 const langs=Object.keys(require('../src/components/catalog/labels.json'));
 assert.equal(langs.length,20);
 for(const lang of langs)if(!['ko','en','ar'].includes(lang)){
  await scenario('tier',lang,1440,24);
  await scenario('nine',lang,390,8);
 }
 assert.equal(rankReads,1);assert(reads<=5);
 // A malformed or truncated response must not be cached as a successful ranking.
 let tries=0;
 const recovery=createDirectory(client,{rpc(){
  tries++;
  return {data:{count:scores.length,items:tries===1?scores.slice(0,1000):scores}};
 }});
 const partial=await recovery.list('tier','ko');
 assert(partial.partial);assert.equal(partial.templates.length,24);
 assert(!partial.templates.some(card=>card.featured));
 const healthy=await recovery.list('tier','ko');
 assert(!healthy.partial);assert(healthy.templates.some(card=>card.featured));
 assert.equal(tries,2);
 const src=fs.readFileSync(filename,'utf8');
 assert(!src.includes('template-selection'));
 for(const f of ['TierListPage','TopNinePage'])assert(!fs.readFileSync('src/components/'+f+'.js','utf8').includes('recordSelection'));
 assert(src.includes('deferUntilVisible viewportMargin="0px"'));
 assert(fs.readFileSync('src/components/TierListPage.js','utf8').includes('mineOnly || !presetSearchFilter'));
 dom.window.close();
})().catch(e=>{console.error(e);process.exitCode=1});

