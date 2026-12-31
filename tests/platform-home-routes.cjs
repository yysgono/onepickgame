const assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),fixture=require('./platform-home-fixtures.cjs');
const rankedTopics = ['Movies', 'Soccer', 'Games', 'Books', 'Music', 'Chess', 'Art', 'Food', 'Sports', 'Travel', 'Shows', 'Space', 'Dance', 'Plants', 'Extra'];
process.env.SUPABASE_URL=process.env.REACT_APP_SUPABASE_URL=process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';process.env.SUPABASE_ANON_KEY=process.env.REACT_APP_SUPABASE_ANON_KEY=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='test-key';
const fs = require('node:fs');
const shell = fs.readFileSync(process.argv[2] || 'public/index.html', 'utf8')
  .replace('</body>', '<script src="/static/js/app.js"></script></body>');
require.cache[require.resolve('../seo-template.cjs')]={exports:{loadSeoTemplate:async()=>shell}};const original=global.fetch,calls=[];
global.fetch=async(input,init)=>{const u=new URL(String(input));assert.equal(u.hostname,'test.invalid');const table=u.pathname.split('/').at(-1);calls.push({table,fields:u.searchParams.get('select'),method:init?.method||'GET'});
if(table==='get_game_searches'||table==='get_popular_searches'){
 const {p_language,p_limit}=JSON.parse(init.body);
 if (table==='get_game_searches' && p_language==='cs') {
   return Response.json({code:'PGRST202',message:'Missing ranking function'},{status:404});
 }
 if (table==='get_popular_searches') assert.equal(p_limit,20);
 const data=[
   {query:p_language+' Soccer',search_count:10},
   {query:p_language+' soccer',search_count:7},
   {query:p_language+' Chess',search_count:4},
   {query:p_language+' Games',count:'15'},
   {query:p_language+' Books',search_count:9},
   {query:p_language+' Music',search_count:9},
   {query:p_language+' Movies',search_count:'101'},
   ...['Art', 'Food', 'Sports', 'Travel', 'Shows', 'Space', 'Dance', 'Plants', 'Extra'].map(topic => ({query: p_language+' '+topic, search_count:3})),
   {query:'private@example.com',search_count:5},
   {query:'porn',search_count:200},
   {query:'야한',search_count:120},
   {query:'rare',search_count:1},
   {query:'wrong language',language:'xx',search_count:12},
   {query:'<script>example</script>',search_count:4}
 ];
 if (table==='get_popular_searches') return Response.json(data);
 return Response.json([...data.map(row=>({...row,game:'all'})),{game:'quiz',query:'Quiz only',search_count:9}]);
}
let data=table==='get_worldcup_play_counts'?[{cup_id:fixture.id,play_count:99}]:fixture.tables[table]||[];return new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}})};
const home=require('../src/seo/platformHome'),app=require('../server');const server=app.listen(0,'127.0.0.1',async()=>{try{
 const base='http://127.0.0.1:'+server.address().port;
 for(const lang of Object.keys(home.COPY)){
  for (const page of ['find-id','find-pw','reset-password']) {
   const response = await original(`${base}/server.js?seo=spa&path=${lang}/${page}`);
   const d = new JSDOM(await response.text()).window.document;
   assert.equal(response.status, 200);
   assert.match(response.headers.get('cache-control'), /no-store/);
   assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
   assert.match(response.headers.get('x-robots-tag'), /noindex/);
   assert.equal(d.documentElement.lang,lang);
   assert.equal(d.querySelector('link[rel=canonical]'),null);
   assert.equal(d.querySelectorAll('meta[name=robots]').length,1);
   assert.match(d.querySelector('meta[name=robots]').content,/noindex/);
   assert(d.querySelector('h1').textContent.length>0);
  }
  for(const page of ['home','worldcup-home']){
   const r=await original(`${base}/?seo=${page}&lang=${lang}`),html=await r.text(),d=new JSDOM(html).window.document;
   assert.equal(r.status,200,html.slice(0,160));assert.equal(d.querySelectorAll('h1').length,1);assert(!d.querySelector('meta[name=robots]').content.includes('noindex'));assert.equal(d.querySelectorAll('title').length,1);assert.equal(d.querySelectorAll('link[rel=alternate][hreflang]').length,21);assert(d.querySelector('script[src="/static/js/app.js"]'));
   assert.equal(d.querySelector('.page-language-links'),null);
   assert.equal(d.documentElement.lang, lang);
   assert.equal(d.documentElement.dir, lang === 'ar' ? 'rtl' : 'ltr');
   assert.equal(d.querySelectorAll('link[rel=icon]').length, 1);
   assert.equal(d.querySelector('link[rel=icon]').getAttribute('href'), '/favicon_512x512.png');
   if (page === 'home') {
    // The external stylesheet may arrive after the first frame. Exercise the
    // embedded layout alone, except in the deliberate missing-CSS fixture.
    const embedded = d.querySelector('#seo-content > style');
    if (embedded.textContent.trim()) {
     const style = selector => d.defaultView.getComputedStyle(d.querySelector(selector));
     assert.equal(style('.onepick-header-main').display, 'grid');
     assert.equal(style('.onepick-header-brand-area').marginTop, '0px');
     assert.equal(style('.onepick-header-brand').display, 'flex');
     assert.equal(style('.home-search input').minHeight, '44px');
     assert(embedded.textContent.includes('.onepick-header--platform:after'));
    }
    assert.equal(d.querySelector('.home-search-terms').dataset.ranked,'true');
    assert.deepEqual([...d.querySelectorAll('.home-search-terms button')].map(b=>b.value),
      rankedTopics.map(word=>lang+' '+word).concat(require('../src/seo/homeSearchCopy.json')[lang].topics.slice(0,5)));
    assert.equal(d.querySelector('.home-search-terms strong').textContent,require('../src/seo/homeSearchCopy.json')[lang].popular);
    if (lang === 'ko') {
     const sites = [...d.querySelectorAll('script[type="application/ld+json"]')]
       .map(tag => JSON.parse(tag.textContent)).filter(value => value['@type'] === 'WebSite');
     assert.equal(sites.length,1);
     assert.equal(sites[0].url,'https://www.onepickgame.com/');
     assert.equal(sites[0].name,'원픽게임');
     assert(sites[0].alternateName.includes('OnePickGame'));
     assert.equal(d.querySelector('meta[property="og:site_name"]').content,sites[0].name);
    }
    for (const [code, path] of [['ko', '/'], ['en','/en'], ['x-default','/']]) {
     assert.equal(d.querySelector(`link[hreflang="${code}"]`).href, 'https://www.onepickgame.com' + path);
    }
   }
   if(page==='home')assert.equal(d.querySelectorAll('.platform-locales a[hreflang]').length,20);
   if(page==='home'){
    assert.equal(d.querySelector('h1').textContent,'One Pick Game');assert.equal(d.querySelector('.platform-hero h1'),null);assert.equal(d.querySelectorAll('.platform-section').length,5);assert.equal(d.querySelector('link[rel=canonical]').href,'https://www.onepickgame.com'+(lang==='ko'?'/':'/'+lang));assert.equal(d.querySelector('.platform-section-worldcup h2 a').getAttribute('href'),`/${lang}/ideal-type-world-cup`);assert.equal(JSON.parse(d.getElementById('platform-home-data').textContent).lang,lang);
   }else{
    assert.equal(d.querySelector('.home-shell-brand').getAttribute('href'),lang==='ko'?'/':'/'+lang);
    assert.equal(d.querySelector('link[rel=canonical]').href,`https://www.onepickgame.com/${lang}/ideal-type-world-cup`);assert.equal(d.querySelector('link[hreflang=x-default]').href,'https://www.onepickgame.com/ko/ideal-type-world-cup');assert(html.includes(`/${lang}/select-round/${fixture.id}`));assert(!d.querySelector('.platform-home'));assert.equal(d.querySelector('script#platform-home-data'),null);
   }
  }
  for (const board of ['notices', 'community']) {
   const response = await original(`${base}/server.js?seo=community-list&lang=${lang}&board=${board}`);
   const document = new JSDOM(await response.text()).window.document;
   assert.equal(response.status, 200);
   assert.equal(document.documentElement.lang, lang);
   assert.equal(document.querySelector('link[rel=canonical]').href, `https://www.onepickgame.com/${lang}/${board}`);
   assert.equal(document.querySelectorAll('link[rel=alternate][hreflang]').length, 21);
   assert.equal(document.querySelector('link[hreflang=x-default]').href, `https://www.onepickgame.com/ko/${board}`);
   assert.equal(document.querySelector(`link[hreflang="${lang}"]`).href, `https://www.onepickgame.com/${lang}/${board}`);
  }
 }
 const vercel = require('../vercel.json');
 const target = path => vercel.routes.find(route => route.src && !route.has && !route.continue && new RegExp('^' + route.src + '$').test(path))?.dest;
 assert.equal(target('/'), '/server.js?seo=home&lang=ko');
 for (const [path, lang, canonical] of [['/', 'ko', '/'], ['/ko', 'ko', '/'], ['/en','en','/en'], ['/ja','ja','/ja']]) {
  const response = await original(base + path, {redirect:'manual'});
  if(path==='/ko'){assert.equal(response.status,308);assert.equal(response.headers.get('location'),'/');continue;}
  const document = new JSDOM(await response.text()).window.document;
  assert.equal(response.status, 200, path);
  assert.equal(response.headers.get('content-language'), lang);
  assert.equal(document.querySelector('link[rel=canonical]').href, 'https://www.onepickgame.com' + canonical);
  assert.equal(document.querySelector('.platform-locales a[aria-current=page]').lang, lang);
 }
 for (const [path, destination] of [
  ['/login', '/ko/login'], ['/signup','/ko/signup'], ['/find-id','/ko/find-id'], ['/find-pw','/ko/find-pw'],
  ['/privacy-policy','/ko/privacy-policy'], ['/terms-of-service','/ko/terms-of-service'],
  ['/suggestions-board','/ko/suggestions-board'], ['/notice','/ko/notices'],
  ['/en/notice','/en/notices'], ['/fr/notice','/fr/notices'],
 ]) {
  const [pathname, query] = target(path).split('?');
  const rewrite = pathname + '?' + query.replace('$1', path.slice(1));
  const response = await original(base + rewrite + '&source=a&source=b', {redirect:'manual'});
  assert.equal(response.status, 308, path);
  assert.equal(response.headers.get('location'), destination + '?source=a&source=b');
 }
 for (const lang of ['ko','en','ja']) {
  for (const page of ['login', 'signup']) {
   const response = await original(`${base}/server.js?seo=private-page&lang=${lang}&page=${page}`);
   const document = new JSDOM(await response.text()).window.document;
   assert.equal(response.status, 200);
   assert.equal(document.documentElement.lang, lang);
   assert.equal(document.querySelector('link[rel=canonical]').href, `https://www.onepickgame.com/${lang}/${page}`);
   assert.match(response.headers.get('x-robots-tag'), /noindex/);
  }
 }
 const q=await original(`${base}/?seo=home&lang=ko&search=football&creator=admin&focus=search`,{redirect:'manual'});assert.equal(q.status,302);assert.equal(q.headers.get('location'),'https://www.onepickgame.com/ko/ideal-type-world-cup?search=football&creator=admin&focus=search');
 const api=await original(base+'/api/platform-home');assert.equal(api.status,200);
 assert.match(api.headers.get('cache-control'),/\bs-maxage=180\b/);
 const homeData = await api.json();
 assert.deepEqual(homeData.popularSearches,rankedTopics.map(word=>'ko '+word));
 const lists=await original(base+'/api/game-searches?lang=ko').then(res=>res.json());
 assert.deepEqual(lists.all,homeData.popularSearches);
 assert.deepEqual(lists.quiz,['Quiz only']);
 assert.equal(calls.filter(c=>c.table==='get_popular_searches').length,1);
 const countPopular=()=>calls.filter(c=>c.table==='get_game_searches').length;
 assert.equal(countPopular(),20);
 const pageData=await original(base+'/api/platform-home?lang=ko&kind=nine&offset=5').then(res=>res.json());
 assert.equal(pageData.popularSearches,undefined);
 assert.equal(countPopular(),20);
 assert.equal(homeData.lang, 'ko');assert.equal(homeData.groups.length,5);assert.equal((await original(base+'/api/platform-home?lang=invalid')).status,400);
 assert.equal((await original(base+'/api/platform-home?lang=ko&kind=wrong')).status,400);assert.equal((await original(base+'/api/platform-home?lang=ko&offset=-1')).status,400);assert.equal((await original(base+'/api/platform-home?lang=ko&limit=41')).status,400);
 const {generateLanguageSitemap,generateSitemapIndex}=await import('../scripts/generate-sitemap.mjs');
 const index=generateSitemapIndex({tier:1,nine:1});
 for(const name of ['worldcups','tier-lists-1','quizzes','top-nine-1'])assert(index.includes('/sitemap-'+name+'.xml'));
 for(const lang of Object.keys(home.COPY)){
  const xml=generateLanguageSitemap(lang,[fixture.cup]);
  assert(xml.includes('/'+lang+'/ideal-type-world-cup'));
  assert(xml.includes('/'+lang+'/result/'+fixture.id));
  assert(!xml.includes('/'+lang+'/select-round/'+fixture.id));
  assert(xml.includes(`<loc>https://www.onepickgame.com/${lang === 'ko' ? '' : lang}</loc>`));
  assert(xml.includes(`<loc>https://www.onepickgame.com/${lang}/privacy-policy</loc>`));
  assert(xml.includes(`<loc>https://www.onepickgame.com/${lang}/community</loc>`));
  assert(xml.includes(`<loc>https://www.onepickgame.com/${lang}/mytop9?category=music</loc>`));
  assert(!xml.includes(`<loc>https://www.onepickgame.com/${lang}/mytop9?category=person</loc>`));
 }
 assert(!calls.some(c=>!['GET','POST'].includes(c.method)));assert(calls.filter(c=>c.method==='POST').every(c=>['get_worldcup_play_counts','get_game_searches','get_popular_searches','get_worldcup_home_charts','search_top_nine_sources'].includes(c.table)));
 console.log('PASS: server home/listing canonicals and hreflangs in 20 languages, five sections and source URLs, legacy query redirects, public API, existing detail sitemap URLs and read-only requests.');
 }catch(e){console.error(e);process.exitCode=1;}finally{server.close();global.fetch=original;}});
