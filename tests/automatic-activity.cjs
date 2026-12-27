const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createDiscovery}=require('../content-discovery.cjs');
const id='f36ba254-140f-4153-b551-e0df5c90674d';
const key=n=>'00000000-1000-4000-8000-'+String(n).padStart(12,'0');
test('recent activity excludes mature subjects before selecting cards',async()=>{
 const tiers=Array.from({length:7},(_,i)=>({id:key(i),title:'축구 '+i,original_language:'ko',last_viewed_at:'2026-12-01'}));
 tiers[0].title='AV 배우 티어표 19금';
 tiers[1].source_worldcup_id=id;
 tiers[2].tier_labels={_titleTranslations:{en:'Adult film actors'}};
 const items={
  tier_lists:tiers,
  top_nine_public_boards:[{id:key(7),title:'Photo',title_is_custom:true,source_worldcup_ids:[id]}],
  get_recent_top_nine_board_ids:[{board_id:key(7)}],
  worldcups:[{id,title:'사진'},{id:key(9),title:'음식'}],
  quizzes:[{id:key(8),title:'사진',source_worldcup_ids:[id],original_language:'ko'}]
 };
 const client={rpc(name){return this.from(name);},from(name){
   const q={data:items[name]||[],then(ok){return Promise.resolve({data:this.data}).then(ok);}};
   for(const key of ['order','limit','select','eq','is','or','not','in','abortSignal'])q[key]=()=>q;
   return q;
 }};
 const d=createDiscovery(client);
 assert.deepEqual((await d.recentTierLists('ko')).map(x=>x.href),[3,4,5,6].map(i=>'/ko/tier-list/'+key(i)));
 assert.deepEqual(await d.recentTopNine('ko'),[]);
 assert.deepEqual(await d.latest('quiz','ko'),[]);
 assert.deepEqual((await d.latestWorldcups('ko')).map(x=>x.href),['/ko/select-round/'+key(9)]);
});
