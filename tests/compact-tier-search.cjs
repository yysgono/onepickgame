const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createDiscovery}=require('../content-discovery.cjs');
const {tierTitleResolver}=require('../src/seo/tierCardTitles');
const {LANGUAGES}=require('../src/seo/sitePaths');
const compact='home_search_tier_titles_v1';
const opts={absentVisibilityColumns:{tier:['is_public','visibility']}};
const makeId=n=>'00000000-1000-4000-8000-'+String(n).padStart(12,'0');
const rows=Array.from({length:801},(_,i)=>({id:makeId(i),title:'롤 '+i,original_language:'ko',
  title_translations:{en:'League '+i},tier_labels:{_titleTranslations:null},view_count:i}));
function fake(code,options=opts) {
 const calls=[];
 const client={from(table){
   const c={table}; calls.push(c);
   return {select(s){c.s=s;return this},gt(_,id){c.after=id;return this},gte(){c.high=true;return this},
     lt(){return this},in(){c.media=true;return this},is(){c.visibility=true;return this},or(){return this},
     order(){return this},limit(n){c.size=n;return this},abortSignal(){return this},
     then(resolve){if(table===compact && code)return resolve({error:{code}});
       const data=!c.high&&!c.media&&[compact,'tier_lists'].includes(table)
        ?rows.filter(r=>!c.after||r.id>c.after).slice(0,c.size):[];
       resolve({data});}
   };
 }};
 const d=createDiscovery(client,Date.now,options);
 return {calls,get:()=>d.search({query:{lang:'ko',q:'롤',kind:'tier'}},{setHeader(){},json:v=>v})};
}
test('tier title cursor only follows full 800-row pages, keeps global ranking',async()=>{
 const slim=fake(),standard=fake(null,{});
 const result=await slim.get();
 assert.deepEqual(result,await standard.get());
 assert.equal(result.partial,false);
 assert.equal(result.groups[0].total,801);
 assert.equal(result.groups[0].rows[0].label,'롤 800');
 assert.equal(slim.calls.filter(c=>c.table===compact).length,3);
 assert(slim.calls.some(c=>c.table===compact&&c.size===800&&c.after===makeId(799)));
 assert(!standard.calls.some(c=>c.table===compact));
 assert(!slim.calls.some(c=>c.table==='tier_lists'&&!c.media));
});
test('missing view retains normal reads, permission and timeout errors never widen reads',async()=>{
 for(const code of ['42P01','PGRST205','42501','57014']){
   const f=fake(code),missing=['42P01','PGRST205'].includes(code);
   const result=await f.get();
   assert.equal(result.partial,!missing);
   assert.equal(f.calls.some(c=>c.table==='tier_lists'&&!c.media&&c.visibility),missing);
   assert.equal(result.groups[0]?.total,missing?801:undefined);
 }
});
test('suppressing identical title maps preserves localized and custom title precedence',()=>{
 for(const legacy of [{en:'League'},{en:'Different',it:'League IT'},{}]){
   const labels={_originalLanguage:'ja',_sourcePresetName:'Original',_customPublicTitle:'Custom',_titleTranslations:legacy};
   const row={title:'日本語',original_language:'ko',title_translations:{en:'League'},tier_labels:labels};
   const slim={...row,tier_labels:{...labels,_titleTranslations:legacy.en==='League'?null:legacy}};
   const before=tierTitleResolver(row,[]),after=tierTitleResolver(slim,[]);
   for(const lang of LANGUAGES)assert.equal(after(lang),before(lang));
 }
});
