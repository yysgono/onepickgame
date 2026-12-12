const assert=require('node:assert/strict'),express=require('express');
require.cache[require.resolve('../seo-template.cjs')]={exports:{loadSeoTemplate:async()=>'<html><head><title>old</title></head><body><div id="root"><div class="loading-screen">Loading...</div></div></body></html>'}};
const filters=[];
const games = Array.from({length:85}, (_,i)=>({
  id:'00000000-1000-4000-8000-'+String(i).padStart(12,'0'),
  title:'Cup '+i, title_translations:{ko:'게임 '+i}, data:[{name:'Do not publish this field'}]
}));
let playReads=0;
const db = {
  from(table) {
    assert.equal(table,'worldcups');
    let key;
    return {
      select(fields) { assert(!fields.includes('data')); return this; },
      is(field,value) { assert.equal(field,'deleted_at'); assert.equal(value,null); return this; },
      or() { return this; },
      eq(field,value) { assert.equal(field,'category'); key=value; return this; },
      order() { return this; },
      range(start,end) {
        filters.push(key);
        const data = key === 'game' ? games.slice().reverse().slice(start,end+1) : [];
        return {data};
      }
    };
  },
  rpc(name) {
    assert.equal(name,'get_worldcup_play_counts');
    playReads++;
    return {
      order(){return this;},
      limit(){return this;},
      abortSignal:async()=>({data:games.map((g,i)=>({cup_id:g.id,play_count:games.length-i}))})
    };
  }
};
const app=express();require('../category-routes.cjs')(app,db,'https://www.onepickgame.com');const server=app.listen(0,'127.0.0.1',async()=>{
 try{
  const base=`http://127.0.0.1:${server.address().port}`;
  for(const lang of Object.keys(require('../src/seo/categoryLabels.json'))){
   for(const slug of ['travel','brands','animals-plants']){
    const response=await fetch(`${base}/?seo=category&lang=${lang}&category=${slug}`);
    assert.equal(response.status,200);
    const html=await response.text();
    assert(html.includes(`rel="canonical" href="https://www.onepickgame.com/${lang}/category/${slug}"`));
    assert.equal((html.match(/<title\b/g)||[]).length,1);
    assert(html.includes('index, follow'));
    assert(filters.includes(slug.replace('-','_')));
   }
   const path=`/${lang}/category/animals-plants`;
   const response=await fetch(`${base}/${lang}/category/animals_plants?sort=recent`);
   assert.equal(response.url,base+path+'?sort=recent');
   assert.equal(response.status,200);
   assert((await response.text()).includes(`rel="canonical" href="https://www.onepickgame.com${path}"`));
   assert(filters.includes('animals_plants'));
  }
  const found = [];
  const list = '/ko/category/game';
  let next = list;
  for (let page=1; next && page<=9; page++) {
    assert.equal(next,list+(page===1?'':'?page='+page));
    const res = await fetch(base+next);
    assert.equal(res.status,200);
    const html = await res.text();
    assert(html.includes('rel="canonical" href="https://www.onepickgame.com'+next+'"'));
    assert(html.includes('hreflang="en" href="https://www.onepickgame.com'+next.replace('/ko/','/en/')+'"'));
    assert(!html.includes('Do not publish this field'));
    found.push(...[...html.matchAll(/select-round\/([\da-f-]+)"/g)].map(match=>match[1]));
    next = html.match(/href="([^"]+)" rel="next"/)?.[1];
  }
  assert.deepEqual(found,games.map(game=>game.id));
  const en=await (await fetch(base+'/server.js?seo=category&category=game&lang=en&page=2')).text();
  assert(en.includes('Cup 12'));
  assert(!en.includes('게임 12'));
  assert.equal(filters.filter(key=>key==='game').length,1,'category titles are shared across pages and languages');
  assert.equal(playReads,1,'play counts are shared across categories');
  for(const page of ['9','0','-2','2.1','x','1&page=2']){
    const res=await fetch(base+list+'?page='+page);
    assert.equal(res.status,404);
    assert((await res.text()).includes('noindex'));
  }
  console.log('PASS: all languages, legacy redirects, canonical URLs and category filters');
 }
 catch(error){console.error(error);process.exitCode=1;}finally{server.close();}
});
