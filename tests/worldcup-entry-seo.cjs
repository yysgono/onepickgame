const assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const id='91b47d8c-72ec-4f4d-94bf-b88537d7da02';
process.env.SUPABASE_URL=process.env.REACT_APP_SUPABASE_URL=process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';
process.env.SUPABASE_ANON_KEY=process.env.REACT_APP_SUPABASE_ANON_KEY=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='test-key';
const shell='<html lang="en"><head><title>Old</title><meta name="description" content="old"><link rel="canonical" href="/old"></head><body style="background:#fff"><div class="shell" id="root"><div><p>Other loading markup</p></div></div><script src="/static/js/app.js"></script></body></html>';
require.cache[require.resolve('../seo-template.cjs')]={exports:{loadSeoTemplate:async()=>shell}};
const cup={id,title:'Cup <title>',title_translations:{ko:'축구 선수 월드컵',en:'Football Players'},description:'Saved description',category:'sports',data:Array.from({length:259},(_,i)=>({id:i+1,name:i===0?'<img src=x onerror=alert(1)>':'Player '+i,image:'https://example.com/image.jpg'}))};
const original=global.fetch;
global.fetch=async input=>{
 const u=new URL(String(input));
 assert.equal(u.hostname,'test.invalid');
 let rows=[];
 if(u.pathname.endsWith('/worldcups')) rows=[cup];
 if(u.pathname.endsWith('/rpc/get_winner_stats')) rows=[
  {candidate_id:'deleted',win_count:500},{candidate_id:4,win_count:4},{candidate_id:2,win_count:2},
  {candidate_id:1,win_count:0},{candidate_id:3,win_count:3}
 ];
 return new Response(JSON.stringify(rows),{headers:{'content-type':'application/json'}});
};
const app=require('../server.js'),langs=Object.keys(require('../src/seo/worldcupViewSeoCopy.json'));
const server=app.listen(0,'127.0.0.1',async()=>{try{
 const base='http://127.0.0.1:'+server.address().port;
 const entry=require('../src/seo/worldcupEntryInfo.cjs');
 const origin='https://www.onepickgame.com';
 const textOnly=Array.from({length:16},(_,index)=>({name:'Name '+index,image:'/default-thumb.png'}));
 for(const lang of langs){
  const path=`/${lang}/category/animals-plants`;
  assert(entry.renderWorldcupEntryInfo({...cup,category:'animals_plants'},lang,origin).includes(origin+path));
  const rewrite=`/server.js?seo=category&lang=${lang}&category=animals_plants&sort=recent`;
  for(const url of [rewrite,`/${lang}/category/animals_plants/?sort=recent`]){
   const redirect=await original(base+url,{redirect:'manual'});
   assert.equal(redirect.status,308);
   assert.equal(redirect.headers.get('location'),path+'?sort=recent');
  }
  for(const data of [undefined,[],[null],textOnly]){
   const links=entry.renderWorldcupCreationLinks({...cup,data},lang,origin);
   assert(links.includes('/tier-list/create/'+id));
   assert(!links.includes('/mytop9/templates/'));
  }
  for(const item of [{image_url:origin+'/animal.jpg'},{youtubeUrl:'https://youtu.be/abc123def45'},{video_url:origin+'/animal.mp4'},{image:'data:image/png;base64,YQ=='}]){
   const links=entry.renderWorldcupCreationLinks({...cup,data:[...textOnly,item]},lang,origin);
   assert(links.includes('/mytop9/templates/'+id));
  }
  const r=await original(`${base}/?seo=worldcup&lang=${lang}&id=${id}`),html=await r.text(),d=new JSDOM(html).window.document;
  assert.equal(r.status,200,html.slice(0,120));assert.equal(d.querySelectorAll('h1').length,1);
  const preview=d.querySelector('main#seo-content.op-round[data-static]');
  assert(preview && preview.querySelector('h1') && preview.querySelector('.op-desc'));
  assert.equal(d.defaultView.getComputedStyle(preview).color,'rgb(34, 30, 59)');
  assert.equal(d.querySelector('.page-language-links'),null);
  assert.deepEqual([...d.querySelectorAll('.worldcup-top-three bdi')].map(item=>item.textContent),
    ['Player 3','Player 2','Player 1']);
  const languageLinks=[...d.querySelectorAll('link[rel=alternate][hreflang]')].filter(link=>link.hreflang!=='x-default');
  assert.equal(languageLinks.length,20);
  assert.deepEqual(new Set(languageLinks.map(link=>link.hreflang)),new Set(langs));
  for(const link of languageLinks)assert.equal(link.href,`https://www.onepickgame.com/${link.hreflang}/select-round/${id}`);
  assert.equal(d.querySelector('.worldcup-entry-count').textContent,require('../src/seo/detailCopy.json')[lang][7].replace('{n}',new Intl.NumberFormat(lang).format(259)));
  assert.deepEqual([...d.querySelectorAll('.worldcup-entry-links a')].map(a=>a.href),[
    origin+'/'+lang+'/result/'+id, origin+'/'+lang+'/category/sports', origin+'/'+lang+'/ideal-type-world-cup',
  ]);
  const creation=[...d.querySelectorAll('.worldcup-creation-links a')];
  assert.deepEqual(creation.map(link=>link.href),[`https://www.onepickgame.com/${lang}/tier-list/create/${id}?from=source-candidates`,`https://www.onepickgame.com/${lang}/mytop9/templates/${id}`]);
  assert.equal(d.querySelector('link[rel=canonical]').href,`https://www.onepickgame.com/${lang}/select-round/${id}`);assert.equal(d.querySelectorAll('meta[name=robots]').length,1);assert(!d.querySelector('meta[name=robots]').content.includes('noindex'));assert(!html.includes('Other loading markup'));assert(d.querySelector('script[src="/static/js/app.js"]'));assert.equal(d.querySelector('#seo-content img'),null);assert(html.includes('&lt;img'));
 }
 // The same saved record can have different topic-specific search and share titles.
 cup.title='방탄소년단 노래 이상형 월드컵';
 cup.category='music';
 cup.title_translations={ja:'BTS',en:'BTS Songs',es:'BTS',de:'BTS Song-Turnier'};
 for(const [lang,expected] of Object.entries({
   ja:'BTS | 推し曲トーナメント',en:'BTS Songs | Song Bracket',
   es:'BTS | Torneo de canciones',de:'BTS Song-Turnier'
 })) {
   const response=await original(`${base}/?seo=worldcup&lang=${lang}&id=${id}`);
   assert.equal(response.status,200);
   const dom=new JSDOM(await response.text());
   const d=dom.window.document;
   assert.equal(d.title,expected+' | OnePickGame');
   assert.equal(d.querySelector('meta[property="og:title"]').content,d.title);
   assert.equal(d.querySelector('meta[name="twitter:title"]').content,d.title);
   assert.equal(d.querySelector('h1').textContent.trim(),cup.title_translations[lang]);
   assert.equal(d.querySelector('link[rel=canonical]').href,origin+'/'+lang+'/select-round/'+id);
   dom.window.close();
 }
 const {generateLanguageSitemap}=await import('../scripts/generate-sitemap.mjs');
 const live=await original(base+'/server.js?seo=worldcup-sitemap');
 assert.equal(live.status,200);
 const entries=await live.text();
 for(const lang of langs){
  const xml=generateLanguageSitemap(lang,[cup]);
  assert(xml.includes(`/${lang}/result/${id}`));
  assert(entries.includes(`/${lang}/select-round/${id}`));
  assert(!xml.includes(`/${lang}/select-round/${id}`));
  assert(!xml.includes(`/${lang}/stats/`));
 }
 const info=require('../src/seo/worldcupEntryInfo.cjs');assert(info.renderWorldcupEntryInfo({...cup,category:'anime_manga'},'ko','https://www.onepickgame.com').includes('/ko/category/anime-manga'));assert(!info.renderWorldcupEntryInfo({...cup,category:'javascript:alert(1)'},'ko','https://www.onepickgame.com').includes('href="javascript:'));
 console.log('PASS: 20-language server entry HTML, live candidate count, result/category links, readable text, canonical and scripts preserved, safe escaping, varied root loader and canonical sitemap entries.');
 }catch(error){console.error(error);process.exitCode=1;}finally{server.close();global.fetch=original;}});
