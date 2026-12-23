const assert=require('node:assert/strict');
process.env.SUPABASE_URL=process.env.REACT_APP_SUPABASE_URL=process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';
process.env.SUPABASE_ANON_KEY=process.env.REACT_APP_SUPABASE_ANON_KEY=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='test-key';
const shell='<html><head><title>old</title><link rel="canonical" href="/old"></head><body><div class="shell" id="root"><div>Changed loading</div></div><script src="/static/js/test.js"></script></body></html>';
require.cache[require.resolve('../seo-template.cjs')]={exports:{loadSeoTemplate:async()=>shell}};
const original=global.fetch;
global.fetch=async(url,opts)=>String(url).startsWith('https://test.invalid')?new Response(JSON.stringify(String(url).includes('/rpc/')?[{cup_id:'009dd2c3-e4ef-429b-8b3d-8e71dc9d4449',play_count:100}]:[{id:'009dd2c3-e4ef-429b-8b3d-8e71dc9d4449',title:'Sample',title_translations:{ko:'테스트 월드컵'}}]),{headers:{'content-type':'application/json'}}):original(url,opts);
const app=require('../server.js');
const server=app.listen(0,'127.0.0.1',async()=>{
 try {
   const copy = require('../src/seo/siteHomeCopy.json');
   const {translationAsset} = require('../translation-assets.cjs');
   for (const lang of Object.keys(copy)) {
     const response = await original(`http://127.0.0.1:${server.address().port}/?seo=home&lang=${lang}`);
     const html = await response.text();
     assert.equal(response.status,200);
     const dom = new (require('jsdom').JSDOM)(html);
     const document = dom.window.document;
     assert.equal(document.title,copy[lang].title,lang);
     assert.equal(document.querySelector('meta[name=description]').content,copy[lang].description);
     assert.equal(document.querySelectorAll('meta[name=description]').length,1);
     assert.equal(document.querySelectorAll('title').length,1);
     for (const key of ['title','description']) {
       for (const selector of ['meta[property="og:'+key+'"]','meta[name="twitter:'+key+'"]']) {
         const tags = document.querySelectorAll(selector);
         assert.equal(tags.length,1,lang+' '+selector);
         assert.equal(tags[0].content,copy[lang][key],lang+' '+selector);
       }
     }
     assert(html.includes(`/${lang}/select-round/009dd2c3`));
     assert(!html.includes('Changed loading'));
     assert(!html.includes('width:1px'));
     assert(html.includes('/static/js/test.js'));
     const script = document.querySelector('#onepick-initial-translations');
     if (lang === 'en') assert.equal(script,null);
     else {
       const asset = translationAsset(lang);
       assert.equal(script?.dataset.language,lang);
       assert.equal(script.getAttribute('src'),asset.url);
       assert(asset.messages.loading);
     }
     dom.window.close();
   }
   console.log('PASS: home middleware, titles and initial translations for all supported languages');
 }
 catch(error){console.error(error);process.exitCode=1;}finally{server.close();global.fetch=original;}
});
