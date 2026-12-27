const {test} = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const {JSDOM} = require('jsdom');
const {createDiscovery,block,install,renderWorldcupSitemap} = require('../content-discovery.cjs');
const {renderHomeBody} = require('../home-seo-support.cjs');
const uuid = n => '00000000-1000-4000-8000-'+String(n).padStart(12,'0');
const worldcup = (n, extra = {}) => ({id:uuid(n),title:'월드컵 '+n,created_at:'2026-11-'+String(n % 28 + 1).padStart(2,'0')+'T08:00:00Z',...extra});
const quiz = (n, cup, extra = {}) => ({...worldcup(n),title:'퀴즈 '+n,title_translations:{en:'Quiz '+n},original_language:'ko',content_languages:['ko','en'],is_published:true,source_worldcup_ids:[cup],...extra});
const tier = (n, cup, extra = {}) => ({...worldcup(n),title:'티어표 '+n,original_language:'ko',source_worldcup_id:cup,...extra});
const nine = (n, cup, extra = {}) => ({...worldcup(n),title:'구절판 '+n,source_worldcup_ids:[cup],...extra});
function fixture(initial, absent = {}) {
 const calls=[], tables=structuredClone(initial);
 // Enabled template metadata is now read independently of category cards.
 if (!tables.top_nine_templates && tables.top_nine_category_cards) {
  tables.top_nine_templates=tables.top_nine_category_cards.map(row=>({
   source_worldcup_id:row.id, title_translations:row.top_nine_title_translations, enabled:true
  }));
 }
 const db={rpc(name){return this.from(name);},from(table){
  let fields='', offset=0, size=1000, overlapsUsed=false;
  const where=[], sorts=[];
  const q={
   select(value){fields=value;return q;},
   is(key,value){where.push(row=>row[key]==value);return q;},
   not(key,operator,value){assert.equal(operator,'is');where.push(row=>row[key]!=value);return q;},
   eq(key,value){where.push(row=>row[key]===value);return q;},
   lt(key,value){where.push(row=>row[key]<value);return q;},
   gte(key,value){where.push(row=>row[key]>=value);return q;},
   gt(key,value){where.push(row=>row[key]>value);return q;},
   or(filter){
    if(filter.startsWith('is_public'))where.push(row=>row.is_public==null||row.is_public===true);
    else if(filter.startsWith('visibility'))where.push(row=>!row.visibility||row.visibility==='public');
    else {const lang=/\{(\w+)\}/.exec(filter)[1];where.push(row=>row.content_languages?.includes(lang)||row.original_language===lang);}
    return q;
   },
   in(key,value){where.push(row=>value.includes(row[key]));return q;},
   contains(key,encoded){where.push(row=>row[key]?.includes(JSON.parse(encoded)[0]));return q;},
   overlaps(key,ids){overlapsUsed=true;where.push(row=>row[key]?.some(id=>ids.includes(id)));return q;},
   order(key,opts){sorts.push([key,opts.ascending]);return q;},
   range(start,end){offset=start;size=end-start+1;return q;},
   limit(value){size=value;return q;},
   abortSignal(signal){assert.ok(signal instanceof AbortSignal);return q;},
   then(resolve,reject){
    calls.push({table,fields,offset,size});
    const missing=(absent[table]||[]).find(field=>fields.split(',').includes(field));
    if(missing)return Promise.resolve({error:{code:'42703',message:'column '+table+'.'+missing+' does not exist'}}).then(resolve,reject);
    if(overlapsUsed&&db.jsonSources?.includes(table))return Promise.resolve({error:{code:'42883',message:'operator does not exist: jsonb && unknown'}}).then(resolve,reject);
    if(db.failed)return Promise.resolve({error:{code:'42501',message:'forbidden'}}).then(resolve,reject);
    const values=(tables[table]||[]).filter(row=>where.every(predicate=>predicate(row))).sort((a,b)=>{
     for(const [key,ascending]of sorts)if(a[key]!==b[key])return (a[key]>b[key]?1:-1)*(ascending?1:-1);
     return 0;
    }).slice(offset,offset+size);
    return Promise.resolve({data:values}).then(resolve,reject);
   }
  };return q;
 }};
 return {db,calls,tables};
}
const origin='https://www.onepickgame.com';
const asDoc=xml=>new JSDOM(xml,{contentType:'application/xml'}).window.document;
test('category HTML orders all public rows like the card RPC across database batches',async()=>{
 const games=Array.from({length:521},(_,i)=>worldcup(i,{category:'game'}));
 const plays=[{cup_id:uuid(1),play_count:10},{cup_id:uuid(0),play_count:5}];
 const f=fixture({worldcups:[...games,worldcup(600,{category:'game',is_public:false}),
  worldcup(601,{category:'game',deleted_at:'2026-11-11'}),worldcup(602,{category:'music'})],
  get_worldcup_play_counts:plays});
 const service=createDiscovery(f.db);
 const pages=await Promise.all(Array.from({length:44},(_,i)=>service.worldcupCategory('game',i+1,12)));
 const sorted=games.slice(2).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
 assert.deepEqual(pages.flatMap(page=>page.items.map(item=>item.id)),[uuid(1),uuid(0),...sorted.map(g=>g.id)]);
 assert(pages.every(page=>page.total===521));
 assert.equal(f.calls.filter(call=>call.table==='worldcups').length,2);
 assert.equal(f.calls.filter(call=>call.table==='get_worldcup_play_counts').length,1);
});
test('new public worldcups appear without a rebuild after cache refresh; deleted and private games are excluded',async()=>{
 const f=fixture({worldcups:[worldcup(1),worldcup(2,{is_public:false}),worldcup(3,{visibility:'unlisted'}),worldcup(4,{visibility:'private'}),worldcup(5,{deleted_at:'2026-11-04'})]});
 let time=0;const service=createDiscovery(f.db,()=>time);
 const [one,two]=await Promise.all([service.sitemap(origin),service.sitemap(origin)]);assert.equal(one,two);
 const locations=[...asDoc(one).querySelectorAll('loc')].map(n=>n.textContent);
 assert.equal(locations.length,20);assert(locations.includes(origin+'/ko/select-round/'+uuid(1)));
 assert(locations.every(url=>url.endsWith(uuid(1))));
 assert.equal(f.calls.length,1);
 f.tables.worldcups.push(worldcup(6,{updated_at:'2026-11-28T00:42:00+09:00'}));
 assert.equal(await service.sitemap(origin),one);
 time+=60001;
 const next=await service.sitemap(origin);assert(next.includes('/ko/select-round/'+uuid(6)));assert(next.includes('2026-11-27T15:42:00.000Z'));
 assert.equal(asDoc(next).querySelectorAll('url').length,40);
 f.tables.worldcups[0].deleted_at='2026-11-28';
 time+=60001;assert(!(await service.sitemap(origin)).includes(uuid(1)));
});
test('legacy visibility columns are discovered once; an authorization error does not fall back',async()=>{
 const f=fixture({worldcups:[worldcup(7)]},{worldcups:['is_public','visibility']});
 let time=0;const service=createDiscovery(f.db,()=>time);
 assert((await service.sitemap(origin)).includes(uuid(7)));
 assert.equal(f.calls.length,3);
 time+=60001;await service.sitemap(origin);assert.equal(f.calls.length,4);
 f.db.failed=true;time+=60001;
 await assert.rejects(service.sitemap(origin),{code:'42501'});
 assert.equal(f.calls.length,5);
});
test('a known schema skips missing visibility columns on the first request', async () => {
 const absent=['is_public','visibility'];
 const f=fixture({
  worldcups:[worldcup(1),worldcup(2,{deleted_at:'2026-12-01'})],
  tier_lists:[tier(10,uuid(1)),tier(11,uuid(1),{deleted_at:'2026-12-01'})],
 },{worldcups:absent,tier_lists:absent});
 const service=createDiscovery(f.db,Date.now,{absentVisibilityColumns:{worldcup:absent,tier:absent}});
 const [cups,tiers]=await Promise.all([service.latest('worldcup','ko'),service.latest('tier','ko')]);
 assert.deepEqual(cups.map(row=>row.href),['/ko/select-round/'+uuid(1)]);
 assert.deepEqual(tiers.map(row=>row.href),['/ko/tier-list/'+uuid(10)]);
 assert.equal(f.calls.length,2);
 assert(f.calls.every(call=>!/(^|,)(is_public|visibility)(,|$)/.test(call.fields)));
 f.db.failed=true;
 await assert.rejects(service.sitemap(origin),{code:'42501'});
});

test('worldcup XML includes older entries beyond 1000 through bounded cursor pages',async()=>{
 const sample=Array.from({length:1020},(_,i)=>worldcup(i+1));
 const f=fixture({worldcups:sample});const xml=await createDiscovery(f.db).sitemap(origin);
 assert.equal((xml.match(/<loc>/g)||[]).length,20400);
 assert.deepEqual(f.calls.map(x=>x.size),[500,500,500]);
 for (const lang of Object.keys(require('../src/seo/detailCopy.json'))) {
  assert(xml.includes('/'+lang+'/select-round/'+uuid(1)));
  assert(xml.includes('/'+lang+'/select-round/'+uuid(1020)));
 }
 const duplicate=renderWorldcupSitemap(origin,[worldcup(1),worldcup(1),{id:'<bad>'}]);assert.equal((duplicate.match(/<loc>/g)||[]).length,20);
});
test('latest links use visible games; shared sources yield actual localized routes and anonymous reads',async()=>{
 const f=fixture({worldcups:[worldcup(1),worldcup(2,{title:'<img src=x onerror=alert(1)>'})],
 quizzes:[quiz(11,uuid(1)),quiz(12,uuid(1),{is_published:false}),quiz(13,uuid(2)),quiz(14,uuid(1),{content_languages:['ja'],original_language:'ja'})],
 tier_lists:[tier(21,uuid(1)),tier(22,uuid(1),{visibility:'private'})],top_nine_public_boards:[nine(31,uuid(1)),nine(32,uuid(2),{unlisted:true})]});
 f.db.jsonSources=['top_nine_public_boards'];
 const service=createDiscovery(f.db);
 const published=await service.latest('quiz','ko');assert.deepEqual(published.map(x=>x.href).sort(),[11,13].map(n=>'/ko/quiz/'+uuid(n)));
 const related=await service.related('worldcup',worldcup(1),'ko');
 assert.deepEqual(related.map(x=>x.href),['/ko/quiz/'+uuid(11),'/ko/tier-list/'+uuid(21),'/ko/mytop9/'+uuid(31)]);
 assert.deepEqual((await service.related('quiz',quiz(11,uuid(1)),'ko')).map(x=>x.href),['/ko/select-round/'+uuid(1),'/ko/tier-list/'+uuid(21),'/ko/mytop9/'+uuid(31)]);
 assert.deepEqual(await service.related('quiz',{source_worldcup_ids:[]},'ko'),[]);
 const latest=await service.latest('worldcup','ko');
 const html=renderHomeBody([worldcup(1)],'ko',{heading:'월드컵'},block(latest,'ko','latest'));
 const doc=new JSDOM(html).window.document;
 assert.equal(doc.querySelector('[data-discovery] a').getAttribute('href'),'/ko/select-round/'+uuid(2));
 assert.equal(doc.querySelector('[data-discovery] img'),null);
 assert(html.includes('새로 올라온 게임'));
 assert(f.calls.every(x=>!x.fields.includes('*')));
});
test('latest worldcups excludes the current game, returns four, and reuses the public snapshot across languages',async()=>{
 const f=fixture({worldcups:Array.from({length:8},(_,i)=>worldcup(i+1))});
 const service=createDiscovery(f.db);
 assert.deepEqual((await service.latestWorldcups('ko',uuid(8))).map(x=>x.href),[7,6,5,4].map(n=>'/ko/select-round/'+uuid(n)));
 assert.deepEqual((await service.latestWorldcups('en',uuid(6))).map(x=>x.href),[8,7,5,4].map(n=>'/en/select-round/'+uuid(n)));
 assert.equal(f.calls.length,1);
});
test('quiz topic never fills missing games from the same category; recent tier cards stop at four',async()=>{
 const cup=worldcup(1,{category:'animals_plants'});
 const otherCup=worldcup(2,{category:'animals_plants'});
 const relatedBoard=nine(31,cup.id,{category:'animals_plants',first_image:'https://example.com/board.webp'});
 const unrelatedBoard=nine(32,otherCup.id,{category:'animals_plants'});
 const tierLists=Array.from({length:6},(_,i)=>tier(21+i,uuid(2),{
  last_viewed_at:'2026-12-0'+(i+1),thumbnail_url:'https://example.com/tier.webp',
 }));
 const tierPreviews=tierLists.map(row=>({
  id:row.id,thumbnail_url:row.thumbnail_url,tiers:{S:['one']},
  candidates:[{id:'one',name:'Example',image:'https://example.com/candidate.webp'}],
 }));
 const f=fixture({worldcups:[cup,otherCup],tier_lists:tierLists,tier_list_home_cards:tierPreviews,top_nine_public_boards:[relatedBoard,unrelatedBoard]});
 const service=createDiscovery(f.db);
 const sections=await service.quizSections(quiz(11,cup.id,{category:'animals_plants'}),'ko');
 assert.deepEqual(sections.links.map(item=>item.href),['/ko/select-round/'+cup.id,'/ko/mytop9/'+relatedBoard.id]);
 assert.equal(sections.links[1].image,relatedBoard.first_image);
 const orphan=await service.quizSections(quiz(12,null,{category:'animals_plants',source_worldcup_ids:[]}),'ko');
 assert.deepEqual(orphan.links,[]);
 const recent=await service.recentTierLists('ko');
 assert.deepEqual(recent.map(item=>item.href),[26,25,24,23].map(n=>'/ko/tier-list/'+uuid(n)));
 const markup=new JSDOM(block(recent,'ko','recent-tier-views')).window.document;
 assert.equal(markup.querySelectorAll('[data-count="4"] .tier-card-preview--ranked').length,4);
 assert.equal(markup.querySelectorAll('[data-tier="S"]').length,4);
 assert.equal(JSON.parse(markup.querySelector('[data-tier-preview]').dataset.tierPreview).tierPreview[0].candidates[0].name,'Example');
});
test('route serves crawlable XML and JSON; invalid IDs and private content never yield discovery links',async t=>{
 const f=fixture({worldcups:[worldcup(1),worldcup(2)],quizzes:[quiz(11,uuid(1))],tier_lists:[],top_nine_public_boards:[]});
 const app=express();install(app,createDiscovery(f.db),origin);const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 for(const path of ['/sitemap-worldcups.xml','/server.js?seo=worldcup-sitemap']){
  const response=await fetch(base+path);assert.equal(response.status,200);assert.match(response.headers.get('Content-Type'),/application\/xml/);assert.match(response.headers.get('Cache-Control'),/s-maxage=300/);
  const urls=[...asDoc(await response.text()).querySelectorAll('loc')].map(node=>node.textContent);
  const languages=Object.keys(require('../src/seo/detailCopy.json'));
  assert.deepEqual(urls.sort(),[uuid(1),uuid(2)].flatMap(id=>languages.map(lang=>origin+'/'+lang+'/select-round/'+id)).sort());
 }
 for(const params of ['kind=worldcup&lang=ko&id=junk','kind=constructor&lang=ko','kind=quiz&lang=abc','kind=tier&lang=ko&id[]=x']){
  assert.equal((await fetch(base+'/api/content-discovery?'+params)).status,400);
 }
 const response=await fetch(base+'/api/content-discovery?kind=worldcup&lang=ko&id='+uuid(1));
 const payload=await response.json();
 assert.deepEqual(payload.links,[]);
 assert.deepEqual(payload.latestWorldcups.map(x=>x.href),['/ko/select-round/'+uuid(2)]);
 const privateBoard=await fetch(base+'/api/content-discovery?kind=nine&lang=ko&id='+uuid(999));
 assert.deepEqual(await privateBoard.json(),{links:[]});
});
test('deployed configuration links the same existing sitemap index to the new route',async()=>{
 const fs=require('node:fs');
 const config=require('../vercel.json');
 assert(config.routes.some(r=>r.src==='/sitemap-worldcups[.]xml$'&&r.dest.endsWith('seo=worldcup-sitemap')));
 assert(config.routes.some(r=>r.src==='/api/content-discovery/?$'&&r.dest==='/server.js'));
 const {generateSitemapIndex}=await import('../scripts/generate-sitemap.mjs');
 const index=generateSitemapIndex();
 const children=[...asDoc(index).querySelectorAll('loc')].map(node=>node.textContent);
 assert(children.includes(origin+'/sitemap-worldcups.xml'));assert(children.includes(origin+'/sitemap-quizzes.xml'));assert(children.includes(origin+'/sitemaps/sitemap-ko-v2.xml'));
 for(const filename of ['sitemap.xml','sitemap_index-v2.xml']){
  assert.equal(fs.readFileSync(require.resolve('../public/'+filename),'utf8'),index);
 }
 const robots=fs.readFileSync(require.resolve('../public/robots.txt'),'utf8').split(/\r?\n/);
 assert(robots.includes('Sitemap: '+origin+'/sitemap-worldcups.xml'));
 const generator=fs.readFileSync('scripts/generate-sitemap.mjs','utf8');
 assert.match(generator,/sitemap_index-v2\.xml/);
 const generated=asDoc(generateSitemapIndex({tier:1001,nine:1}));
 const urls=[...generated.querySelectorAll('loc')].map(node=>node.textContent);
 assert(urls.includes(origin+'/sitemap-quizzes.xml'));
 assert(urls.includes(origin+'/sitemap-tier-lists-2.xml'));
});

test('search ranks public matches before pagination and reuses play counts across languages', async () => {
  const cups = Array.from({length:7}, (_, index) => worldcup(index + 1, {
    title: index ? '최애 아이돌 ' + index : '아이돌', is_tier_preset: index < 2
  }));
  cups[6].preview_0_image = 'https://example.com/missing.mp4';
  cups[6].preview_0_url = 'https://example.com/image?token=private';
  cups[6].preview_1_image_url = 'https://example.com/second.jpg';
  cups[6].preview_2_youtube_url = 'https://youtu.be/12345678901';
  cups[6].preview_3_image = 'https://example.com/backup.jpg';
  const plays = Array.from({length:1001}, (_, index) => ({
    cup_id: uuid(index + 1), play_count: String(index + 1)
  }));
  cups.push(worldcup(1001,{title:'해외 아이돌'}));
  const f = fixture({
    worldcups: cups,
    get_worldcup_play_counts: plays,
    random_pick_play_counts: [{mode:'wheel', play_count:12}, {mode:'lotto', play_count:90}],
    quizzes: [
      quiz(1,uuid(1),{title:'아이돌',play_count:8}),
      quiz(2,uuid(2),{title:'최애 아이돌',play_count:'100'}),
      quiz(3,uuid(3),{title:'아이돌',play_count:900,is_published:false})
    ],
    tier_lists: [
      tier(1,uuid(1),{title:'아이돌',view_count:8}),
      tier(2,uuid(2),{title:'내 아이돌',view_count:6}),
      tier(3,uuid(2),{title:'다른 제목',view_count:7}),
      tier(4,uuid(1),{title:'아이돌',view_count:900,is_public:false})
    ],
    top_nine_category_cards: cups.slice(0,2).map(cup=>({id:cup.id})),
    top_nine_public_boards: [
      nine(1,uuid(1),{title:'아이돌 모음',view_count:7,source_worldcup_ids:[uuid(1),uuid(1)]}),
      nine(2,uuid(2),{title:'아이돌',view_count:12})
    ]
  });
  let now = 0;
  const service = createDiscovery(f.db, () => now);
  const search = params => service.search({query:{q:'아이돌',lang:'ko',...params}}, {setHeader(){},json:data=>data});
  const {groups,partial} = await search();
  assert.equal(partial,false);
  const [cupsGroup,boards,tiers,quizzes] = groups;
  const next = await search({kind:'worldcup',offset:'5'});
  const combined = [...cupsGroup.rows, ...next.groups[0].rows];
  assert.deepEqual(combined.map(row=>row.href),[1001,7,6,5,4,3,2,1].map(id=>'/ko/select-round/'+uuid(id)));
  assert.deepEqual(combined[1].images,['https://example.com/second.jpg','https://i.ytimg.com/vi/12345678901/hqdefault.jpg']);
  assert.deepEqual(combined[1].backups,['https://example.com/backup.jpg']);
  assert(!JSON.stringify(groups).includes('private'));
  assert.equal(quizzes.rows[0].href,'/ko/quiz/'+uuid(2));
  assert.equal(tiers.rows[0].href,'/ko/tier-list/create/'+uuid(2));
  assert.equal(tiers.rows.find(row=>!row.template).href,'/ko/tier-list/'+uuid(1));
  assert.equal(boards.rows[0].href,'/ko/mytop9/'+uuid(2),'exact title wins a view-count tie');
  assert.equal(boards.rows[1].href,'/ko/mytop9/templates/'+uuid(2));
  assert(!f.calls.some(call=>call.table==='random_pick_play_counts'));
  assert(f.calls.some(call=>call.fields.includes('preview_1_image_url:data->1->>image_url')));
  assert(f.calls.some(call=>call.table==='quizzes' && call.fields.includes('play_count')));
  assert(f.calls.some(call=>call.table==='tier_lists' && call.fields.includes('view_count')));
  assert(f.calls.some(call=>call.table==='top_nine_public_boards' && call.fields.includes('view_count')));
  assert.equal((await search({kind:'random',q:'뽑기'})).groups[0].rows[0].mode,'lotto');
  await search({lang:'en',kind:'worldcup'});
  assert.equal(f.calls.filter(call=>call.table==='get_worldcup_play_counts').length,2);
  now += 120001;
  f.tables.get_worldcup_play_counts[0].play_count = 2000;
  assert.equal((await search({kind:'worldcup'})).groups[0].rows[0].href,'/ko/select-round/'+uuid(1));
  now += 120001;
  f.db.rpc = () => {throw Error('offline');};
  const offline = await search({kind:'worldcup'});
  assert.equal(offline.groups[0].total,8);
  assert.equal(offline.groups[0].rows[0].label,'아이돌');
});

test('home search matches template display titles before ranking, including inherited titles', async () => {
  const voice = worldcup(1, {
    title:'남자 여자 성우 이상형 월드컵', original_language:'ko',
    title_translations:{en:'Male and female voice actors'},
    is_tier_preset:true, tier_preset_title_translations:{ko:'성우 티어표'}
  });
  const singer = worldcup(2, {
    title:'가수 월드컵', original_language:'ko', is_tier_preset:true,
    tier_preset_title_translations:{ko:'남자 가수 티어표'}
  });
  const actor = worldcup(3, {title:'남자 배우 월드컵', original_language:'ko', is_tier_preset:true});
  const f = fixture({
    worldcups:[voice, singer, actor],
    top_nine_category_cards:[
      {id:voice.id, top_nine_title_translations:{ko:'최애 성우 취향표 구절판'}},
      {id:singer.id, top_nine_title_translations:{ko:'남자 최애 가수 구절판'}},
      {id:actor.id, top_nine_title_translations:{ko:' '}}
    ],
    top_nine_public_boards:[nine(1,voice.id,{title:'내 성우 모음', view_count:10000})],
    tier_lists:[tier(1,voice.id,{title:'내 성우 순위', view_count:10000})]
  });
  const service = createDiscovery(f.db);
  const search = params => service.search({query:{lang:'ko',q:'남자',...params}}, {setHeader(){},json:data=>data});
  const results = await search();
  assert.equal(results.partial,false);
  const labels = (data,kind) => data.groups.find(group=>group.kind===kind).rows.map(row=>row.label);
  assert(labels(results,'worldcup').includes(voice.title));
  assert.deepEqual(labels(results,'nine'),['남자 최애 가수 구절판', actor.title, '최애 성우 취향표 구절판']);
  assert.deepEqual(labels(results,'tier'),['남자 가수 티어표', actor.title, '성우 티어표']);
  for (const kind of ['nine','tier']) {
    const page = await search({kind,offset:'1'});
    assert.equal(page.groups[0].total,3);
    assert.deepEqual(labels(page,kind),[actor.title, kind==='nine'?'최애 성우 취향표 구절판':'성우 티어표']);
    assert.equal(labels(await search({kind,q:'성우'}),kind)[0],kind==='nine'?'최애 성우 취향표 구절판':'성우 티어표');
    assert.deepEqual(labels(await search({kind,lang:'en',q:'voice'}),kind),[voice.title_translations.en]);
  }
});

test('home search includes recommended templates missing a category and avoids duplicate cards', async () => {
  const unassigned = {id:uuid(1), top_nine_title_translations:{ko:'치어리더 구절판'}, category:'korea'};
  const assigned = {id:uuid(2), top_nine_title_translations:{ko:'치어리더 응원단 구절판'}};
  const f = fixture({
    worldcups:[worldcup(1), worldcup(2), worldcup(3)],
    top_nine_category_cards:[assigned],
    top_nine_templates:[unassigned, assigned, {...unassigned,id:uuid(3)}, {...unassigned,id:uuid(4)}]
      .map(row=>({source_worldcup_id:row.id, title_translations:row.top_nine_title_translations, enabled:row.id!==uuid(3)}))
  });
  const service = createDiscovery(f.db);
  const {groups, partial} = await service.search({query:{lang:'ko', q:'치어리더', kind:'nine'}},
    {setHeader(){}, json:data=>data});
  assert.equal(partial, false);
  assert.deepEqual(groups[0].rows.map(r => r.href).sort(),
    [1, 2].map(n => '/ko/mytop9/templates/' + uuid(n)));
});

test('enabled preset titles paginate without loading recommendation media or category lists', async () => {
  const presets = Array.from({length:1001}, (_,i)=>({source_worldcup_id:uuid(i+1), enabled:true,
    title_translations:{ko:'추천 '+i}}));
  const f = fixture({worldcups:[worldcup(1001)],top_nine_templates:presets});
  const service = createDiscovery(f.db);
  const response = await service.search({query:{lang:'ko',q:'추천 1000',kind:'nine'}},
    {setHeader(){},json:data=>data});
  assert.equal(response.partial,false);
  assert.deepEqual(response.groups[0].rows.map(r=>r.href),['/ko/mytop9/templates/'+uuid(1001)]);
  assert.equal(f.calls.filter(q=>q.table==='top_nine_templates').length,2);
  assert(!f.calls.some(q=>['search_top_nine_sources','top_nine_template_categories'].includes(q.table)));
});

test('home search shares paged public titles across locales and honours quiz restrictions', async () => {
  const cup = worldcup(1, {
    title: '최애 축구 선수', original_language: 'ko', title_translations: {en: 'Football players'},
    tier_preset_title_translations: {ko: '축구 선수 티어표 만들기'}, is_tier_preset: true
  });
  const f = fixture({
    worldcups: [
      cup, worldcup(2,{title:'축구 비공개',visibility:'private'}), worldcup(3,{title:'축구 삭제',deleted_at:'2026-11-02'}),
      ...Array.from({length:501},(_,i)=>worldcup(i+5,{title:'축구 클럽 '+i}))
    ],
    worldcup_card_previews: [{cup_id:cup.id,image_urls:['https://example.com/first.png','https://example.com/second.png']}],
    top_nine_thumbnails: [{source_worldcup_id:cup.id,image_url:'https://irfyuvuazhujtlgpkfci.supabase.co/storage/v1/render/image/public/covers/nine.png?width=480'}],
    tier_preset_thumbnails: [{source_worldcup_id:cup.id,image_url:'https://example.com/tier.png'}],
    top_nine_category_cards: [{id:cup.id,top_nine_title_translations:{ko:'축구 선수 구절판 만들기'}}],
    top_nine_public_boards: [nine(1,cup.id,{title:'축구 선수 구절판 만들기 - test',thumbnail_url:'https://example.com/center.jpg'})],
    tier_lists: [tier(1,cup.id,{title:'축구 선수 티어표 만들기 - test',thumbnail_url:'https://example.com/rank.jpg'}),tier(2,cup.id,{title:'축구 비공개',is_public:false})],
    quizzes: [
      quiz(1,cup.id,{title:'축구 퀴즈',thumbnail_url:'https://example.com/quiz.jpg',title_translations:{},content_languages:['fr']}),
      quiz(2,cup.id,{title:'축구 미게시',is_published:false})
    ]
  });
  const app = express();
  install(app,createDiscovery(f.db),origin);
  const server = await new Promise(resolve => {
    const http = app.listen(0,'127.0.0.1',() => resolve(http));
  });
  const request = params => fetch('http://127.0.0.1:' + server.address().port + '/api/home-search?' + new URLSearchParams(params));
  try {
    const [ko,en] = await Promise.all(['ko','en'].map(lang => request({lang,q:'축구'}).then(r => r.json())));
    assert.equal(ko.partial,false);
    assert.deepEqual(ko.groups.map(g=>g.kind),['worldcup','nine','tier','quiz']);
    assert(ko.groups.every(group=>group.label && group.href.startsWith('/ko/')));
    assert.equal(ko.groups[0].total,502);
    assert.equal(ko.groups[0].rows.length,5);
    assert.equal(ko.groups[3].total,1);
    assert.equal(ko.groups[2].total,2);
    assert.equal(ko.groups[1].total,2);
    assert.equal(ko.groups[1].rows[0].href,'/ko/mytop9/templates/'+cup.id);
    assert.equal(ko.groups[1].rows[0].label,'축구 선수 구절판 만들기');
    assert.equal(ko.groups[2].rows[0].href,'/ko/tier-list/create/'+cup.id);
    assert.equal(en.groups.some(group=>group.kind==='quiz'),false);
    const next = await request({lang:'ko',q:'축구',kind:'worldcup',offset:500}).then(r=>r.json());
    assert.equal(next.groups[0].rows.length,2);
    assert.equal(f.calls.filter(call=>call.fields.includes('title') && call.table!=='top_nine_templates').length,6,'one paged title catalogue across searches');
    assert.deepEqual(next.groups[0].rows.at(-1).images,['https://example.com/first.png','https://example.com/second.png']);
    assert.equal(ko.groups[3].rows[0].image,'https://example.com/quiz.jpg');
    assert.equal(ko.groups[2].rows[0].image,'https://example.com/tier.png');
    assert.equal(ko.groups[2].rows[1].image,'https://example.com/rank.jpg');
    assert.equal(ko.groups[1].rows[0].image,'https://irfyuvuazhujtlgpkfci.supabase.co/storage/v1/object/public/covers/nine.png');
    assert.equal(ko.groups[1].rows[1].image,'https://example.com/center.jpg');
    assert.equal(f.calls.filter(call=>call.table==='top_nine_thumbnails').length,1);
    assert.equal(f.calls.filter(call=>call.table==='tier_preset_thumbnails').length,1);
    assert.equal(f.calls.filter(call=>call.table==='quizzes' && call.fields.includes('thumbnail_url')).length,1);
    assert(f.calls.every(call=>!/(^|,)(data|slots|candidates|user_id|email|password)(,|$)/.test(call.fields)));
    const game = await request({lang:'ko',q:'사다리타기'}).then(r=>r.json());
    assert.equal(game.groups[0].rows[0].href,'/ko/random-pick/ladder');
    assert.equal(game.groups[0].rows[0].mode,'ladder');
    const translated = await request({lang:'en',q:'football'}).then(r=>r.json());
    assert.equal(translated.groups[0].rows[0].label,'Football players');
    assert.deepEqual((await request({lang:'ko',q:'<script>'}).then(r=>r.json())).groups,[]);
    for(const q of [' ', 'x'.repeat(101)])assert.equal((await request({lang:'ko',q})).status,400);
    assert.equal((await request({lang:'xx',q:'a'})).status,400);
  } finally {
    server.close();
  }
});

test('recent My Top 9 titles match public details across languages, with one cached batch and intact manual titles',async()=>{
 const source=uuid(9),en='My Top 9 Cookie Run Cookies Template',ko='최애 쿠키런 쿠키 구절판 만들기';
 const boards=[nine(12,source,{title:en+' - admin',title_is_custom:false}),
  nine(13,source,{title:en+' - reader',title_is_custom:true}),
  nine(14,source,{title:'My own title',title_is_custom:false}),
  nine(15,source,{source_worldcup_ids:[],title:'Another custom title'})];
 const f=fixture({get_recent_top_nine_board_ids:boards.map(row=>({board_id:row.id})),
  top_nine_public_boards:boards,worldcups:[worldcup(9)],
  top_nine_templates:[{source_worldcup_id:source,title_translations:{ko,en}}]});
 const service=createDiscovery(f.db);
 const [korean,english]=await Promise.all([service.recentTopNine('ko'),service.recentTopNine('en')]);
 assert.deepEqual(korean.map(row=>row.label),[ko+' - admin',...boards.slice(1).map(row=>row.title)]);
 assert.deepEqual(english.map(row=>row.label),boards.map(row=>row.title));
 assert.equal(korean[0].href,'/ko/mytop9/'+boards[0].id);
 assert.equal(english[0].href,'/en/mytop9/'+boards[0].id);
 assert(!JSON.stringify(korean).includes('titleSources'));
 assert(!JSON.stringify(korean).includes('title_translations'));
 for(const table of ['top_nine_templates','worldcups','top_nine_public_boards'])
  assert.equal(f.calls.filter(c=>c.table===table).length,1);
 assert(!f.calls.filter(c=>c.table==='worldcups').some(c=>c.fields.includes('data')));
 const custom=fixture({get_recent_top_nine_board_ids:[{board_id:boards[1].id}],top_nine_public_boards:boards});
 assert.equal((await createDiscovery(custom.db).recentTopNine('ko'))[0].label,boards[1].title);
 assert(!custom.calls.some(c=>c.table==='worldcups'||c.table==='top_nine_templates'));
});

test('standalone quiz covers survive home search, home cards and server rendering', async () => {
  const home = require('../src/seo/platformHome');
  const cards = require('./platform-home-fixtures.cjs');
  const {inlineQuizThumbnail} = require('../src/utils/inlineQuizThumbnail');
  for (const url of ['data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA"A',
    'data:image/webp;base64,' + 'A'.repeat(200004)]) assert.equal(inlineQuizThumbnail(url), '');
  for (const type of ['png','webp']) {
    const url = 'data:image/' + type + ';base64,AAAA';
    const row = quiz(1, null, {title:'세계 수도 퀴즈', source_worldcup_ids:[], thumbnail_url:url});
    const service = createDiscovery(fixture({quizzes:[row]}).db);
    const result = await service.search({query:{lang:'ko',q:'수도',kind:'quiz'}}, {setHeader(){},json:data=>data});
    assert.equal(result.groups[0].rows[0].image, url);
    const data = await home.load(cards.client(new Set(), {quizzes:[row]}), 'ko');
    assert.equal(data.groups.find(g=>g.kind==='quiz').rows[0].image, url);
    assert.ok(home.render(data,'ko').includes('src="' + url + '"'));
  }
});
