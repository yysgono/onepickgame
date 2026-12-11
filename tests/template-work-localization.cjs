const assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const core=require('../src/components/topNine/localizedBoardTitleCore'),server=require('../src/components/topNine/localizedTitle.cjs'),discovery=require('../src/seo/templateDiscovery');
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
// Configured titles must not be expanded, even for old saved title variants.
const configured={id:'configured',top_nine_title_translations:{ko:'카드파이트 뱅가드 카드 구절판',en:'Cardfight Vanguard Cards Top 9'}};
assert.equal(core.localizedBoardTitle({title:'카드파이트 뱅가드 카드 구절판 - admin',source_worldcup_ids:['configured']},[configured],'ko'),'카드파이트 뱅가드 카드 구절판 - admin');
assert.equal(core.localizedBoardTitle({title:'카드파이트 뱅가드 카드 구절판 취향표 - admin',source_worldcup_ids:['configured']},[configured],'ko'),'카드파이트 뱅가드 카드 구절판 - admin');
assert.equal(require('../src/components/topNine/templateIntro.cjs').templatePageTitle(configured,'ko'),'카드파이트 뱅가드 카드 구절판');
const sources=[{id,title:'최고의 게임 이상형 월드컵',title_translations:{en:'Best Games Bracket'},top_nine_title_translations:{ko:'최애 게임 구절판 취향표 만들기',en:'My Top 9 Games Template'}},{id:other,title:'가수 월드컵',top_nine_title_translations:{ko:'최애 가수 구절판 취향표',en:'My Top 9 Singers'}}];
const boards=[{id:'00000000-0000-4000-8000-000000000003',title:'최애 게임 구절판 만들기 - admin',source_worldcup_ids:[id],category:'game',view_count:10},{id:'00000000-0000-4000-8000-000000000004',title:'최애 가수 구절판 - user',source_worldcup_ids:[other],category:'game',view_count:5}];
let sourceReads=0;
const client={rpc:async()=>({data:[]}),from(table){let filters=[];let max=99;return{select(fields){if(fields==='id,title,title_translations,original_language')sourceReads++;return this},is(){return this},in(key,values){filters.push(row=>values.includes(row[key]));return this},eq(key,v){filters.push(row=>row[key]===v);return this},contains(key,values){filters.push(row=>(typeof values==='string'?JSON.parse(values):values).every(id=>(row[key]||[]).includes(id)));return this},order(){return this},limit(n){max=n;return this},abortSignal(){return this},then(resolve,reject){let data=table==='top_nine_public_boards'?boards:table==='worldcups'?sources:table==='top_nine_templates'?sources.map(row=>({source_worldcup_id:row.id,title_translations:row.top_nine_title_translations})):[];return Promise.resolve({data:data.filter(row=>filters.every(f=>f(row))).slice(0,max)}).then(resolve,reject)}}}};
(async()=>{
 assert.equal(core.localizedBoardTitle(boards[0],sources,'en'),'My Top 9 Games Template - admin');assert.equal(core.localizedBoardTitle(boards[0],sources,'ko'),'최애 게임 구절판 취향표 만들기 - admin');assert.equal(server.localizedBoardTitle(boards[0],sources,'en'),'My Top 9 Games Template - admin');
 assert.equal(core.localizedBoardTitle({...boards[0],title:'내가 직접 쓴 제목 - admin'},sources,'en'),'내가 직접 쓴 제목 - admin');
 const translated={...sources[0],top_nine_title_translations:Object.fromEntries(Object.keys(discovery.COPY).map(lang=>[lang,'Grid '+lang]))};
 for(const lang of Object.keys(discovery.COPY))assert.equal(core.localizedBoardTitle({...boards[0],title:'Grid ko - admin'},[translated],lang),'Grid '+lang+' - admin');
 const groups=await discovery.load(client,{...sources[0],category:'game'},'nine','en');assert.equal(groups.works[0].label,'My Top 9 Games Template - admin');assert.equal(groups.works[1].label,'My Top 9 Singers - user');assert(sourceReads>0,'Other templates must load title metadata');assert.equal(boards[0].title,'최애 게임 구절판 만들기 - admin');
 const dom=new JSDOM(discovery.render(groups,'nine','en','https://www.onepickgame.com'));const d=dom.window.document;assert.equal(d.querySelector('.td-source-card small'),null);assert.equal(d.querySelector('.td-source-group h2').textContent,discovery.COPY.en.source);assert(d.querySelector('.td-card-rail').textContent.includes('My Top 9 Games Template - admin'));dom.window.close();
 console.log('PASS: translated template work titles, legacy Korean title variants, preserved nickname/custom text, category-work source metadata, 20-language switching, unchanged stored titles and no repeated source-card caption.');
})().catch(error=>{console.error(error);process.exitCode=1});
