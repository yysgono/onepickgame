const fs=require('fs'),assert=require('node:assert/strict'),babel=require('@babel/core');
function load(file,mocks={}){const m={exports:{}};new Function('require','module','exports',babel.transformSync(fs.readFileSync(file,'utf8'),{presets:[['@babel/preset-env',{targets:{node:'current'}}]],configFile:false,babelrc:false}).code)(key=>{if(key in mocks)return mocks[key];throw Error('Missing mock '+key)},m,m.exports);return m.exports;}
const activity=load('src/utils/recentContentActivity.js'),recommend=load('src/utils/resultRecommendations.js',{'./recentContentActivity':activity,'./rankRecentWorldcups':require('../src/utils/rankRecentWorldcups.js'),'./sourceArrayFilter':require('../src/utils/sourceArrayFilter.js')});
const now=Date.parse('2026-11-16T09:00:00Z'),time=minutes=>new Date(now-minutes*60000).toISOString();
let fixtures={},calls=[],sourceResponse=null;
const client={from(table){const q={table,filters:[],orders:[],cap:100,fields:''};const api={select(v){q.fields=v;return this},order(k,o){q.orders.push([k,o]);return this},limit(n){q.cap=n;return this},is(k,v){q.filters.push(r=>r[k]==v);return this},in(k,values){q.filters.push(r=>values.includes(r[k]));return this},eq(k,v){q.filters.push(r=>(k==='tier_labels->>_sourcePresetName'?r.tier_labels?._sourcePresetName:r[k])===v);return this},neq(k,v){q.filters.push(r=>r[k]!==v);return this},or(value){
 const source=value.match(/^source_worldcup_id\.eq\.([^,]+),and\(source_worldcup_id\.is\.null,tier_labels->>_sourceWorldcupId\.eq\.([^)]+)\)$/);
 if(source){assert.equal(source[1],source[2]);q.filters.push(r=>r.source_worldcup_id===source[1]||r.source_worldcup_id==null&&r.tier_labels?._sourceWorldcupId===source[1]);}
 else{const author=value.match(/^(user_id|author_id|guest_id)\.is\.null,\1\.neq\.(.+)$/);assert(author);q.filters.push(r=>r[author[1]]!==author[2]);}
 return this;
},contains(k,v){q.sourceFilter=v;q.filters.push(r=>(Array.isArray(v)?v:JSON.parse(v)).every(x=>(r[k]||[]).includes(x)));return this},then(resolve,reject){calls.push(q);if(q.sourceFilter&&sourceResponse){const result=sourceResponse(q.sourceFilter);if(result)return Promise.resolve(result).then(resolve,reject);}let data=(fixtures[table]||[]).filter(row=>q.filters.every(f=>f(row)));data.sort((a,b)=>{for(const[k,o]of q.orders){if(a[k]===b[k])continue;if(a[k]==null)return 1;if(b[k]==null)return -1;return(a[k]<b[k]?-1:1)*(o.ascending?1:-1)}return 0});return Promise.resolve({data:data.slice(0,q.cap)}).then(resolve,reject)}};return api}};
(async()=>{
 const repeated=Array.from({length:4},(_,i)=>({cup_id:'same',quiz_id:'same',created_at:time(i*2+3)}));
 fixtures={winner_logs:repeated,quiz_attempts:repeated,worldcups:[{id:'same',title:'Same',category:'game'}],quizzes:[{id:'same',title:'Same quiz',category:'game',is_published:true}]};
 for(const kind of ['worldcup','quiz']){const rows=await activity.loadRecentContentActivity(client,kind);assert.equal(rows.length,4);assert.equal(rows[0].cup.id,'same');assert.equal(new Set(rows.map(r=>r.eventKey)).size,4);assert.equal(rows[0].time,time(3));}
 assert(calls.find(q=>q.table==='quizzes').fields.split(',').includes('source_worldcup_ids'));
 const {showSuggestedQuiz}=load('src/components/quizVisibility.js',{'../seo/homeExposure':require('../src/seo/homeExposure')});
 assert.equal(showSuggestedQuiz({title:'성인 배우 이름 맞히기'}),false);
 assert.equal(showSuggestedQuiz({title:'Quiz',title_translations:{en:'Adult actress quiz'}}),false);
 assert.equal(showSuggestedQuiz({title:'Quiz',source_worldcup_ids:['f36ba254-140f-4153-b551-e0df5c90674d']}),false);
 assert.equal(showSuggestedQuiz({title:'음식 퀴즈',source_worldcup_ids:null}),true);
 assert.equal(activity.formatRecentActivity(time(3),'ko',now),'3분 전');assert.equal(activity.formatRecentActivity(time(300),'ko',now),'5시간 전');assert.equal(activity.formatRecentActivity(time(3),'en',now),'3 minutes ago');assert.match(activity.formatRecentActivity(time(1500),'ko',now),/^2026\.11\./);assert.equal(activity.formatRecentActivity('bad','ko',now),'');
 fixtures.worldcups=[{id:'11111111-1234-4321-8123-123456789012',category:'game'},{id:'different',category:'food'},{id:'same-category',category:'game'},{id:'another',category:'game'}];fixtures.winner_logs=['11111111-1234-4321-8123-123456789012','different','different','same-category','another'].map((cup_id,i)=>({cup_id,created_at:time(i+1)}));
 let rows=await recommend.loadResultRecommendations(client,{kind:'worldcup',id:'11111111-1234-4321-8123-123456789012',category:'game'});assert.deepEqual(rows.map(r=>r.id),['same-category','another','different']);assert(calls.some(q=>q.fields==='id,preview:data->0'));
 const template='12345678-1234-4321-8123-123456789012';
 for(const kind of ['tier','nine']){
  const base=(id,views,category,source)=>({id,view_count:views,category,source_worldcup_id:source,source_worldcup_ids:[source],created_at:time(1),tier_labels:{_sourcePresetName:source}});
  fixtures[kind==='tier'?'tier_lists':'top_nine_public_boards']=[base('self',999,'game',template),base('same-low',2,'game',template),base('same-high',7,'game',template),base('category',100,'game','other'),base('other',500,'food','other'),{...base('removed',999,'game',template),deleted_at:time(1)}];
  if(kind==='nine')fixtures.top_nine_public_boards.pop();
  calls=[];rows=await recommend.loadResultRecommendations(client,{kind,id:'self',category:'game',sourceId:template,sourceIds:[template]});assert.deepEqual(rows.map(r=>r.id),['same-high','same-low','category','other']);assert(calls.every(q=>!q.fields.split(',').includes('candidates')&&!q.fields.split(',').includes('data')));
 }
 calls=[];rows=await recommend.loadResultRecommendations(client,{kind:'tier',id:'self',category:'game',presetName:template});assert.equal(rows[0].id,'same-high');assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 const sourceId='12345678-1234-4321-8123-123456789012',authorId='abcdef12-1234-4321-8123-123456789012';
 fixtures.tier_lists=[
   {id:'same-high',source_worldcup_id:sourceId,view_count:7},
   {id:'legacy',tier_labels:{_sourceWorldcupId:sourceId},view_count:2},
   {id:'same-author',source_worldcup_id:sourceId,user_id:authorId,view_count:300},
   {id:'self',source_worldcup_id:sourceId,view_count:500},
   {id:'other',source_worldcup_id:'other',category:'game',tier_labels:{_sourceWorldcupId:sourceId},view_count:100},
   {id:'preset-only',tier_labels:{_sourcePresetName:'template'},view_count:200},
   {id:'removed',source_worldcup_id:sourceId,deleted_at:time(1)},
 ];
 calls=[];rows=await recommend.loadResultRecommendations(client,{kind:'tier',id:'self',category:'game',sourceId,authorId,presetName:template,topicOnly:true});
 assert.deepEqual(rows.map(r=>r.id),['same-high','legacy']);assert.equal(calls.length,1);
 calls=[];rows=await recommend.loadResultRecommendations(client,{kind:'tier',id:'self',category:'game',presetName:template,topicOnly:true});
 assert.deepEqual(rows,[]);assert.equal(calls.length,0);
 rows=await recommend.loadResultRecommendations(client,{kind:'tier',id:'self',topicOnly:true});assert.deepEqual(rows,[]);
 fixtures.top_nine_public_boards=[
   {id:'self',source_worldcup_ids:[sourceId],author_id:authorId},
   {id:'same-author',source_worldcup_ids:[sourceId],author_id:authorId},
   {id:'other-author',source_worldcup_ids:[sourceId],slots:[{src:'preview'}]},
   {id:'unrelated',source_worldcup_ids:[],category:'game'},
 ];
 rows=await recommend.loadResultRecommendations(client,{kind:'nine',id:'self',sourceIds:[sourceId],authorId,category:'game',topicOnly:true});
 assert.deepEqual(rows.map(r=>r.id),['other-author']);
 assert.equal(rows[0].slots[0].src,'preview');
 for(const [first,retries] of [
  [{data:[]},0],
  [{error:{code:'57014',message:'canceling statement due to statement timeout'}},0],
  [{error:{code:'22P02',message:'invalid input syntax for type json'}},1]
 ]){
  calls=[];
  sourceResponse=value=>Array.isArray(value)?first:null;
  rows=await recommend.loadResultRecommendations(client,{kind:'nine',id:'self',sourceIds:[sourceId],authorId,topicOnly:true});
  assert.deepEqual(calls.map(q=>q.sourceFilter),[[sourceId],...(retries?[JSON.stringify([sourceId])]:[])]);
  assert.deepEqual(rows.map(r=>r.id),retries?['other-author']:[]);
 }
 console.log('PASS: repeated worldcup/quiz events, relative 24-hour timestamps, unique recent worldcup recommendations, same-template popularity/category fallback, self/deleted exclusion and bounded metadata queries.');
})().catch(error=>{console.error(error);process.exitCode=1});
