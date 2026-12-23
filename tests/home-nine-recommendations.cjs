const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const labels=require('../src/components/catalog/labels.json');
const home=require('../src/seo/platformHome');
const {merge}=require('../src/seo/platformHomeData');
const {createDirectory}=require('../template-directory.cjs');
const {renderTopNineHtml}=require('../top-nine-routes.cjs');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=n=>({id:id(n),title:'Source '+n,sort_order:n,thumbnail:'https://example.org/'+n+'.jpg',
 top_nine_title_translations:Object.fromEntries(Object.keys(labels).map(lang=>[lang,lang+' <Top> '+n]))});
const shell='<html><head></head><body><div id="root"></div></body></html>';
test('six admin picks independent of board rankings, translated in 20 locales with unchanged tier section',async()=>{
 let calls=0,thumbs=0;
 const source=[{...row(0),enabled:false},{...row(9),unlisted:true},{...row(10),deleted_at:'yesterday'},
  {...row(11),is_public:false},{...row(12),id:'bad'},row(3),row(3),row(2),row(1),row(5),row(4),row(7),row(6)];
 const directory=createDirectory({
  rpc(name,params){
   assert.equal(name,'search_top_nine_sources');
   assert.deepEqual(params,{p_query:'',p_offset:0,p_recommended:true});calls++;
   return Promise.resolve({data:source});
  },
  from(table){
   assert.equal(table,'top_nine_thumbnails');thumbs++;
   return {select(){return this},in(key,ids){
    assert.deepEqual(ids,[1,2,3,4,5,6].map(id));
    return Promise.resolve({data:[{source_worldcup_id:id(1),image_url:'https://example.org/custom.jpg'}]});
   }};
  }
 });
 assert.equal(Object.keys(labels).length,20);
 await Promise.all(Object.keys(labels).map(async lang=>{
  const data=home.empty(lang);
  data.groups[2].rows=[{href:'/'+lang+'/tier-list/'+id(50),label:'Tier',template:{label:'Original tier',href:'/'+lang+'/tier-list/create/'+id(3)}}];
  const original=new JSDOM(home.render(data,lang)).window.document.querySelector('.platform-section-tier').outerHTML;
  data.ninePicks=await directory.homeNine(lang);
  assert.deepEqual(merge(data,null,lang).ninePicks,data.ninePicks);
  const d=new JSDOM(home.render(data,lang)).window.document;
  assert.equal(d.querySelector('.platform-section-tier').outerHTML,original);
  assert.equal(d.querySelectorAll('.platform-nine-picks').length,1);
  assert.equal(d.querySelector('.platform-section-nine h3').textContent,labels[lang].recommendedNine);
  const items=[...d.querySelectorAll('.platform-nine-picks a')];
  assert.equal(items.length,6);
  items.forEach((item,i)=>{
   assert.equal(item.getAttribute('href'),'/'+lang+'/mytop9/templates/'+id(i+1));
   assert.equal(item.textContent,lang+' <Top> '+(i+1));
   assert.equal(item.querySelector('img').loading||item.querySelector('img').getAttribute('loading'),'lazy');
  });
  assert.equal(items[0].querySelector('img').src,'https://example.org/custom.jpg');
  for(const category of ['all','games']){
   const templates=[row(1)];
   const html=renderTopNineHtml(shell,'https://www.onepickgame.com',lang,{templates,category,directory:{templates}});
   const doc=new JSDOM(html).window.document;
   const list=doc.querySelector('a[href$="/templates/'+id(1)+'"]').closest('section');
   assert.equal(list.querySelector('h2').textContent,category==='all'?labels[lang].recommendedNine:labels[lang].nine);
  }
 }));
 assert.equal(calls,1);assert.equal(thumbs,1);
});
test('no picks means no recommendation block, and a thumbnail outage keeps the base image',async()=>{
 const data=home.empty('ko');data.ninePicks=[];
 assert(!home.render(data,'ko').includes('platform-nine-picks'));
 const client={rpc:()=>({data:[row(1)]}),from:()=>({select(){return this},in(){return {error:Error('offline')}}})};
 const picks=await createDirectory(client).homeNine('ko');
 assert.equal(picks[0].image,row(1).thumbnail);
});
