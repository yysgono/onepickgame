const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
process.env.SUPABASE_URL=process.env.REACT_APP_SUPABASE_URL=process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';
process.env.SUPABASE_ANON_KEY=process.env.REACT_APP_SUPABASE_ANON_KEY=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='test-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY='test-admin';
const shell='<html lang="en"><head><title>Old</title></head><body><div id="root"></div><script defer src="/static/js/app.js"></script></body></html>';
require.cache[require.resolve('../seo-template.cjs')]={exports:{loadSeoTemplate:async()=>shell}};
const makeId=n=>'00000000-1000-4000-8000-'+String(n).padStart(12,'0');
const older=makeId(1), newlyPublished=makeId(3), relatedQuiz=makeId(4), relatedTier=makeId(5), relatedNine=makeId(6), playedQuiz=makeId(7);
const rootCup={id:newlyPublished,title:'Newest worldcup',title_translations:{ko:'최신 월드컵'},category:'game',created_at:'2026-11-28',data:[{id:'a',name:'A'}, {id:'b',name:'B'}]};
const tables={
 blog_posts:[{id:7,language:'ko',slug:'published-blog',content:'not returned in sitemap'}],
 worldcups:[{...rootCup,id:older,title:'Popular worldcup',title_translations:{ko:'인기 월드컵'},created_at:'2026-10-01',first_image:'https://example.com/recent.jpg?v=2'},rootCup],
 quizzes:[{id:relatedQuiz,title:'Related quiz',title_translations:{ko:'같은 주제 퀴즈'},category:'game',original_language:'ko',content_languages:['ko'],source_worldcup_ids:[newlyPublished],question_count:2,created_at:'2026-11-28',is_published:true,thumbnail_url:'https://example.com/quiz.png'}],
 tier_lists:[{id:relatedTier,title:'Related tier',title_translations:{ko:'같은 후보 티어표'},category:'game',original_language:'ko',source_worldcup_id:newlyPublished,tier_labels:{},created_at:'2026-11-28',candidates:[],tiers:{}}],
 top_nine_public_boards:[{id:relatedNine,title:'같은 후보 구절판',source_worldcup_ids:[newlyPublished],title_is_custom:true,created_at:'2026-11-28',slots:[]}],
};
const recentBoard=makeId(9), removedBoard=makeId(10);
tables.top_nine_public_boards.push({
 id:recentBoard,title:'My Top 9 Cookie Run Cookies Template - admin',title_is_custom:false,source_worldcup_ids:[older],created_at:'2026-11-22',design:'cards',
 slots:[{id:'tn-empty-cell',src:'https://example.com/empty.png'},{id:'one',src:'https://example.com/preview.webp',zoom:1.5},{id:'two',src:'https://example.com/second.webp'}],
});
tables.top_nine_templates=[{source_worldcup_id:older,title_translations:{en:'My Top 9 Cookie Run Cookies Template',ko:'최애 쿠키런 쿠키 구절판 만들기'}}];
tables.get_recent_top_nine_board_ids=[{board_id:removedBoard},{board_id:recentBoard},{board_id:relatedNine}];
const recentTier=makeId(8);
tables.tier_lists[0].last_viewed_at='2026-11-30';
tables.tier_lists[0].thumbnail_url='https://example.com/tier.png';
tables.tier_lists.push({...tables.tier_lists[0],id:recentTier,title:'Newest tier',created_at:'2026-11-29',last_viewed_at:'2026-11-28',source_worldcup_id:older});
tables.quizzes.push({...tables.quizzes[0],id:playedQuiz,title_translations:{ko:'최근 퀴즈'},thumbnail_url:'https://example.com/played.png',source_worldcup_ids:[older]});
tables.quiz_attempts=[{quiz_id:relatedQuiz,created_at:'2026-11-30'},{quiz_id:playedQuiz,created_at:'2026-11-29'},{quiz_id:playedQuiz,created_at:'2026-11-28'}];
const requests=[];
const realFetch=global.fetch;
global.fetch=async (target,options)=>{
 const url=new URL(String(target));assert.equal(url.hostname,'test.invalid');
 const table=url.pathname.split('/').at(-1),query=url.searchParams,selected=query.get('select'),headers=new Headers(options?.headers);
 requests.push({table,selected,authorization:headers.get('authorization'),where:query.toString()});
 let data=table==='get_worldcup_play_counts'?[{cup_id:older,play_count:99}]:tables[table]||[];
 if(options?.method==='HEAD')return new Response(null,{headers:{'content-range':'*/'+data.length}});
 let id=query.get('id');
 if(id?.startsWith('eq.'))data=data.filter(x=>x.id===id.slice(3));
 if(id?.startsWith('in.'))data=data.filter(x=>id.includes(x.id));
 const source=query.get('source_worldcup_id');
 if(source?.startsWith('in.'))data=data.filter(row=>source.includes(row.source_worldcup_id));
 if(query.get('order')?.startsWith('created_at.desc'))data=data.slice().sort((a,b)=>b.created_at.localeCompare(a.created_at));
 if(query.get('last_viewed_at')==='not.is.null')data=data.filter(x=>x.last_viewed_at);
 if(query.get('order')?.startsWith('last_viewed_at.desc'))data=data.slice().sort((a,b)=>b.last_viewed_at.localeCompare(a.last_viewed_at));
 if(query.get('is_tier_preset'))data=[];
 if((headers.get('accept')||'').includes('vnd.pgrst.object'))data=data[0]||null;
 return new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
};
const app=require('../server.js');
test('actual Express routes keep old links, add new links and restrict discovery to public credentials',async t=>{
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(()=>{server.close();global.fetch=realFetch;});
 const base='http://127.0.0.1:'+server.address().port;
 async function call(query){
  const res=await realFetch(base+'/?'+query);
  assert.equal(res.status,200,query);
  const doc=new JSDOM(await res.text()).window.document;
  return {doc,res,links:[...doc.querySelectorAll('[data-discovery=related] a, [data-discovery=latest] a')].map(a=>a.getAttribute('href')),latestWorldcups:[...doc.querySelectorAll('[data-discovery=latest-worldcups] a')].map(a=>a.getAttribute('href'))};
 }
 const list=await call('seo=worldcup-home&lang=ko');
 assert(list.doc.querySelector('.cup-popular-chart .cup-chart-list a[href="/ko/select-round/'+older+'"]'));
 assert(list.latestWorldcups.includes('/ko/select-round/'+newlyPublished));
 assert.equal(list.doc.querySelector('[data-discovery=latest-worldcups] h2').textContent,'최근 만들어진 월드컵');
 assert.equal(list.doc.querySelector('link[rel=canonical]').href,'https://www.onepickgame.com/ko/ideal-type-world-cup');
 assert.equal(list.doc.title,'이상형 월드컵 인기 순위와 주제별 모음 | 원픽게임');
 const categories=[...list.doc.querySelectorAll('.worldcup-categories a')];
 assert.deepEqual(categories.map(a=>a.href).sort(), require('../src/seo/categorySeo').hubFooterLinks('ko').map(x=>x.href).sort());
 assert(categories.some(a=>a.href==='/ko/category/animals-plants'));
 const quizList=await call('seo=quiz-list&lang=ko');
 assert.deepEqual(quizList.links,[]);
 const tierList=await call('seo=tier-list-list&lang=ko');
 const viewed=tierList.doc.querySelector('[data-discovery=recent-tier-views]');
 assert.equal(viewed.querySelector('h2').textContent,'최근 조회된 티어표');
 assert.equal(viewed.querySelector('a').getAttribute('href'),'/ko/tier-list/'+relatedTier);
 assert.equal(viewed.querySelector('img').getAttribute('src'),'https://example.com/tier.png');
 const viewedApi=await realFetch(base+'/api/content-discovery?kind=tier&lang=ko');
 assert.deepEqual((await viewedApi.json()).links.map(item=>item.href),[relatedTier,recentTier].map(id=>'/ko/tier-list/'+id));
 const cup=await call('seo=worldcup&lang=ko&id='+newlyPublished);
 assert.deepEqual(cup.latestWorldcups,['/ko/select-round/'+older]);
 assert.equal(cup.doc.querySelector('[data-discovery=latest-worldcups] a').dataset.preview,'https://example.com/recent.jpg?v=2');
 assert.equal(cup.doc.querySelectorAll('[data-discovery=latest-worldcups] img').length,0);
 assert(requests.some(row=>row.table==='worldcups' && row.selected?.includes('first_image:data->0->>image')));

 assert.deepEqual(cup.links,[]);
 assert.deepEqual([...cup.doc.querySelectorAll('.worldcup-creation-links a')].map(link=>new URL(link.href).pathname+new URL(link.href).search),[
  '/ko/tier-list/create/'+newlyPublished+'?from=source-candidates',
 ]);
 const beforeDetail=requests.length;
 const quiz=await call('seo=quiz-detail&lang=ko&id='+relatedQuiz);
 assert.equal(requests.slice(beforeDetail).filter(r=>r.table==='quizzes' && r.where.includes('id=eq.'+relatedQuiz)).length,1);
 assert.equal(quiz.doc.querySelectorAll('[data-discovery=quiz-topic]').length,1);
 assert(quiz.doc.querySelector('[data-discovery=quiz-topic] a[href="/ko/select-round/'+newlyPublished+'"]'));
 const played=quiz.doc.querySelector('[data-discovery=recent-quizzes]');
 assert.deepEqual([...played.querySelectorAll('a')].map(a=>a.getAttribute('href')),['/ko/quiz/'+playedQuiz]);
 assert.equal(played.querySelector('img').getAttribute('src'),'https://example.com/played.png');
 const tier=await call('seo=tier-list&lang=ko&id='+relatedTier);
 assert.deepEqual(tier.links,[]);
 assert.equal(tier.doc.querySelector('[data-discovery=latest-tier-lists] h2').textContent,'최근 만들어진 티어표');
 assert.deepEqual([...tier.doc.querySelectorAll('[data-discovery=latest-tier-lists] a')].map(a=>a.getAttribute('href')),['/ko/tier-list/'+recentTier]);
 const tierApi=await realFetch(base+'/api/content-discovery?kind=tier&lang=ko&id='+relatedTier);
 assert.deepEqual((await tierApi.json()).links.map(item=>item.href),['/ko/tier-list/'+recentTier]);
 const topNineList=await call('seo=top-nine&lang=ko');
 const randomList=await call('seo=random-pick&lang=ko');
 assert.equal(list.doc.querySelectorAll('.game-guide details').length,3);
 assert.equal(topNineList.doc.querySelectorAll('.game-guide details').length,3);
 for(const {doc} of [quizList,tierList,randomList]){
   assert.equal(doc.querySelectorAll('.game-guide details').length,2,doc.title);
 }
 assert.equal(cup.doc.querySelector('.game-guide'),null);
 const recentBoards=topNineList.doc.querySelector('[data-discovery=recent-nine-views]');
 assert.equal(recentBoards.querySelector('h2').textContent,'최근 조회된 구절판 취향표');
 assert.deepEqual([...recentBoards.querySelectorAll('a')].map(a=>a.getAttribute('href')),[recentBoard,relatedNine].map(id=>'/ko/mytop9/'+id));
 assert.equal(recentBoards.querySelector('a').textContent.trim(),'최애 쿠키런 쿠키 구절판 만들기 - admin');
 const fullBoard=recentBoards.querySelector('.discovery-board-preview.is-grid');
 assert.equal(fullBoard.children.length,9);
 assert.deepEqual([...fullBoard.querySelectorAll('img')].map(img=>img.getAttribute('src')),['https://example.com/preview.webp','https://example.com/second.webp']);
 const snapshot=JSON.parse(recentBoards.querySelector('[data-board-preview]').dataset.boardPreview);
 assert.equal(snapshot.slots[0],null);
 assert.equal(snapshot.slots[1].zoom,1.5);
 const nineApi=await realFetch(base+'/api/content-discovery?kind=nine&lang=ko');
 const recentPayload=(await nineApi.json()).links;
 assert.deepEqual(recentPayload.map(link=>link.href),[recentBoard,relatedNine].map(id=>'/ko/mytop9/'+id));
 assert.deepEqual(recentPayload[0].boardPreview,snapshot);
 assert.equal(recentPayload[0].label,'최애 쿠키런 쿠키 구절판 만들기 - admin');
 const enRecent=await (await realFetch(base+'/api/content-discovery?kind=nine&lang=en')).json();
 assert.equal(enRecent.links[0].label,'My Top 9 Cookie Run Cookies Template - admin');
 assert(requests.some(item=>item.table==='get_recent_top_nine_board_ids'&&item.authorization==='Bearer test-anon'));
 const nine=await call('seo=top-nine-board&lang=ko&id='+relatedNine);
 assert.deepEqual(nine.links,[]);
 assert.equal(nine.res.headers.get('cache-control'),'no-store');
 const xml=await realFetch(base+'/server.js?seo=worldcup-sitemap'); assert.equal(xml.status,200);
 assert((await xml.text()).includes('/ko/select-round/'+newlyPublished));
 for(const [path, seo, href] of [
   ['sitemap-tier-lists.xml','tier-list-sitemap','/ko/tier-list/'+relatedTier],
   ['sitemap-top-nine.xml','top-nine-sitemap','/ko/mytop9/'+relatedNine],
 ]){
   for(const endpoint of ['/'+path,'/server.js?seo='+seo]){
     const sitemap=await realFetch(base+endpoint);
     assert.equal(sitemap.status,200);
     assert.match(sitemap.headers.get('cache-control'),/s-maxage=300/);
     const part='/'+path.replace('.xml','-1.xml');
     assert((await sitemap.text()).includes(part));
     const items=await realFetch(base+part);
     assert.equal(items.status,200);
     assert((await items.text()).includes(href));
   }
 }
 for(const endpoint of ['/sitemaps/sitemap-blog.xml','/api/sitemap-blog','/server.js?seo=blog-sitemap']){
    const sitemap=await realFetch(base+endpoint);
    assert.equal(sitemap.status,200);
    assert.match(sitemap.headers.get('cache-control'),/s-maxage=300/);
    const body=await sitemap.text();
    assert(body.includes('/ko/blog/published-blog'));
    assert(!body.includes('not returned in sitemap'));
 }
 const blogReads=requests.filter(item=>item.table==='blog_posts');
 assert.equal(blogReads.length,1);
 assert.equal(blogReads[0].authorization,'Bearer test-anon');
 assert.equal(blogReads[0].selected,'id,language,slug');
 const sitemapReads=requests.filter(item=>(item.table==='top_nine_public_boards'&&item.selected==='id,created_at')||(item.table==='tier_lists'&&item.selected==='id,created_at,updated_at'));
 assert.equal(sitemapReads.length,2);
 assert(sitemapReads.every(item=>item.authorization==='Bearer test-anon'));

 assert(requests.filter(item=>item.selected?.startsWith('id,created_at,updated_at')||item.where.includes('source_worldcup_id=')).every(item=>item.authorization==='Bearer test-anon'));
});
