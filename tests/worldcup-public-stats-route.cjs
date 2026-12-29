const assert=require('node:assert/strict'),express=require('express'),{JSDOM}=require('jsdom');
const shell='<html><head><title>Shell</title><meta property="og:image" content="old"><meta name="twitter:image" content="old"><link rel="stylesheet" href="/static/css/app.css"></head><body><div id="root"><p>Loading...</p></div><script src="/static/js/app.js"></script></body></html>';
require.cache[require.resolve('../seo-template.cjs')]={exports:{loadSeoTemplate:async()=>shell}};
const register=require('../worldcup-view-routes.cjs'),copy=require('../src/seo/worldcupPublicStatsCopy.json');
const id='a1111111-1111-4111-8111-111111111111',cup={id,title:'Worldcup',data:[{id:'a',name:'Winner',name_translations:{ko:'실제 우승 후보'},image:'https://example.com/winner.jpg'},{id:'b',name:'Other'}]},stats=[{candidate_id:'b',win_count:1,total_games:183,match_wins:4,match_count:10},{candidate_id:'a',win_count:8,total_games:183,match_wins:16,match_count:20}];
let mode='ready',calls=0,missing=false;
const client={from:()=>({select(){return this},eq(){return this},is(){return this},maybeSingle:async()=>({data:missing?null:cup})}),rpc:(name,args)=>{calls++;assert.equal(name,'get_winner_stats');assert.deepEqual(args,{p_cup_id:id,p_from:null,p_to:null});return{select(fields){assert.equal(fields,'i:candidate_id,w:win_count,x:match_wins,m:match_count,t:total_games');return this},abortSignal(signal){assert(signal instanceof AbortSignal);if(mode==='reject')return Promise.reject(Error('network'));return Promise.resolve(mode==='error'?{error:{code:'DB_DOWN'}}:{data:mode==='empty'?[]:mode==='invalid'?null:stats.map(r=>({i:r.candidate_id,w:r.win_count,x:r.match_wins,m:r.match_count,t:r.total_games}))});}}}};
const app=express();register(app,client,'https://www.onepickgame.com');app.use((req,res)=>res.status(404).send('Not found'));
const server=app.listen(0,'127.0.0.1',async()=>{
 const base='http://127.0.0.1:'+server.address().port;
 try{
  for(const lang of Object.keys(copy))for(const kind of ['result','stats']){
   if(kind==='stats'){
    const before=calls,redirect=await fetch(`${base}/${lang}/stats/${id}`,{redirect:'manual'});
    assert.equal(redirect.status,301);assert.equal(redirect.headers.get('location'),`https://www.onepickgame.com/${lang}/result/${id}`);assert.equal(calls,before);
   }
   const response=await fetch(`${base}/${lang}/result/${id}`),doc=new JSDOM(await response.text()).window.document;
   for(const selector of ['meta[property="og:image"]','meta[name="twitter:image"]']){
    assert.deepEqual([...doc.querySelectorAll(selector)].map(tag=>tag.content),[cup.data[0].image]);
   }
   assert.equal(doc.querySelector('meta[property="og:image:alt"]').content,doc.querySelector('h1').textContent);
   assert.equal(doc.querySelector('meta[name="twitter:card"]').content,'summary_large_image');
   assert.equal(doc.querySelector('meta[property="og:image:width"]'),null);
   assert.equal(response.status,200);assert.equal(doc.querySelectorAll('tbody tr').length,2);assert.equal(doc.querySelector('tbody th').textContent,lang==='ko'?'실제 우승 후보':'Winner');assert.equal(doc.querySelectorAll('tbody tr')[0].querySelectorAll('td')[2].textContent,'4.4%');assert.equal(doc.querySelector('link[rel=canonical]').href,`https://www.onepickgame.com/${lang}/result/${id}`);assert(response.headers.get('cache-control').includes('s-maxage=300'));assert.equal(doc.querySelector('script[src]').getAttribute('src'),'/static/js/app.js');assert.equal(doc.querySelectorAll('meta[name=robots]').length,1);
  }
  const resultDescription=async ()=>(new JSDOM(await (await fetch(`${base}/ko/result/${id}`)).text())).window.document.querySelector('meta[name=description]').content;
  const {resultImage}=require('../src/seo/worldcupMetadata');
  const bad=['/default-thumb.png','/video.mp4','/sound.ogg','//other.test/pic.jpg','javascript:alert(1)',
    'data:image/jpeg;base64,abc','https://example.org/storage/v1/object/sign/a.jpg?token=test'];
  const emptyCup={...cup,data:bad.map(image=>({image}))};
  const render=(cup,kind='result')=>new JSDOM(register.renderWorldcupViewHtml(shell,'https://www.onepickgame.com','ko',kind,cup)).window.document;
  assert.equal(render(emptyCup).querySelector('meta[property="og:image"]').content,'https://www.onepickgame.com/onepick-social.png');
  assert.equal(render(cup,'match').querySelector('meta[property="og:image"]'),null);
  assert.equal(resultImage(cup,{image:'/personal.jpg'}),'/personal.jpg');
  assert.equal(resultImage({...cup,thumbnail:'/cover.jpg'}),'/cover.jpg');
  assert.equal(resultImage({data:[{youtubeUrl:'https://youtu.be/abcdefghijk'}]}),'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg');
  const local=render({...emptyCup,title:'A & "B"',data:[...emptyCup.data,{image_url:'/images/nine.webp?a=1&b=2'}]});
  assert.equal(local.querySelector('meta[name="twitter:image"]').content,'https://www.onepickgame.com/images/nine.webp?a=1&b=2');
  assert.equal(local.querySelector('meta[name="twitter:image:alt"]').content,local.querySelector('h1').textContent);
  // Reverse the stored order to ensure the summary follows the podium.
  cup.data.reverse();
  const rankedDoc=new JSDOM(await (await fetch(base+'/ko/result/'+id)).text()).window.document;
  assert.match(rankedDoc.querySelector('main > p').textContent,/실제 우승 후보, Other/);
  for(const selector of ['meta[name=description]','meta[property="og:description"]']){
   assert.match(rankedDoc.querySelector(selector).content,/실제 우승 후보, Other/);
  }
  cup.data.reverse();
  cup.description='Winner ; Other';
  assert.match(await resultDescription(),/결과입니다\. 실제 우승 후보, Other 등 후보의 순위와 우승률/);
  cup.description='제작자가 직접 쓴 설명';
  assert.equal(await resultDescription(),cup.description);
  cup.original_language='en';
  cup.description='A saved English description.';
  cup.description_translations={ko:'첫째 줄입니다.\r\n둘째 줄입니다.'};
  const describe=async lang=>(new JSDOM(await (await fetch(`${base}/${lang}/result/${id}`)).text())).window.document;
  const localizedResult=await describe('ko');
  assert.equal(localizedResult.querySelector('main > p').textContent,'첫째 줄입니다.\n둘째 줄입니다.');
  assert.equal(localizedResult.querySelector('meta[name=description]').content,'첫째 줄입니다. 둘째 줄입니다.');
  assert.match(localizedResult.querySelector('main > p').getAttribute('style'),/-webkit-line-clamp:2/);
  assert.equal((await describe('en')).querySelector('main > p').textContent,cup.description);
  assert.match((await describe('fr')).querySelector('main > p').textContent,/^Résultats de Worldcup\.\n/);
  cup.original_language='ko';
  delete cup.description_translations;
  const incorrectSource=await describe('ko');
  assert.match(incorrectSource.querySelector('main > p').textContent,/결과입니다\.\n실제 우승 후보/);
  delete cup.original_language;
  delete cup.description;
  const before=calls,match=await fetch(`${base}/ko/match/${id}/16`),matchHtml=await match.text();assert.equal(calls,before);assert(!matchHtml.includes('<table'));assert.equal(match.headers.get('x-robots-tag'),'noindex,follow');assert.equal(match.headers.get('cache-control'),'no-store');
  const redirectRewrite=await fetch(`${base}/?seo=worldcup-view&lang=ko&view=stats&id=${id}&period=month`,{redirect:'manual'});assert.equal(redirectRewrite.status,301);assert.equal(redirectRewrite.headers.get('location'),`https://www.onepickgame.com/ko/result/${id}?period=month`);
  const rewrite=await fetch(`${base}/?seo=worldcup-view&lang=ko&view=result&id=${id}`);assert.equal(rewrite.status,200);assert((await rewrite.text()).includes('실제 우승 후보'));
  for(mode of ['error','reject','invalid']){
   const response=await fetch(`${base}/ko/result/${id}`),html=await response.text();assert.equal(response.status,200);assert(html.includes(copy.ko.unavailable));assert(!html.includes('<table'));assert(html.includes('Worldcup'));assert(html.includes('/static/js/app.js'));assert.equal(response.headers.get('cache-control'),'no-store');
  }
  mode='empty';const empty=await fetch(`${base}/ko/result/${id}`);assert((await empty.text()).includes(copy.ko.empty));
  missing=true;const count=calls,notFound=await fetch(`${base}/ko/result/${id}`);assert.equal(notFound.status,404);assert.equal(calls,count);
  missing=false;const invalid=await fetch(`${base}/ko/result/not-a-uuid`);assert.equal(invalid.status,404);assert.equal(calls,count);
  console.log('PASS: actual Express routes for 20 languages, result canonical, legacy stats 301, preserved public query, rewrite/cache/scripts, no match RPC, graceful unavailable/empty states and missing/invalid IDs.');
 }catch(error){console.error(error);process.exitCode=1;}finally{server.close();}
});
