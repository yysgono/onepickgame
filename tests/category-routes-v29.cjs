const assert=require('node:assert/strict'),express=require('express');
require.cache[require.resolve('../seo-template.cjs')]={exports:{loadSeoTemplate:async()=>'<html><head><title>old</title></head><body><div id="root"><div class="loading-screen">Loading...</div></div></body></html>'}};
const filters=[];const db={from(table){assert.equal(table,'worldcups');return{select(){return this},is(){return this},eq(field,value){assert.equal(field,'category');filters.push(value);return this},order(){return this},async limit(){return{data:[]}}};}};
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
    assert.equal(filters.at(-1),slug.replace('-','_'));
   }
   const path=`/${lang}/category/animals-plants`;
   const response=await fetch(`${base}/${lang}/category/animals_plants?sort=recent`);
   assert.equal(response.url,base+path+'?sort=recent');
   assert.equal(response.status,200);
   assert((await response.text()).includes(`rel="canonical" href="https://www.onepickgame.com${path}"`));
   assert.equal(filters.at(-1),'animals_plants');
  }
  console.log('PASS: all languages, legacy redirects, canonical URLs and category filters');
 }
 catch(error){console.error(error);process.exitCode=1;}finally{server.close();}
});
