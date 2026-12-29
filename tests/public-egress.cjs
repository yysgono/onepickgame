'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createDirectory}=require('../template-directory.cjs');
const {LANGUAGES}=require('../src/seo/sitePaths');
const discovery=require('../src/seo/templateDiscovery');
const {loadPublicStats,renderPublicStats}=require('../worldcup-public-stats.cjs');
const {entryRanking}=require('../src/utils/worldcupRanking');

const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const titles=label=>Object.fromEntries(LANGUAGES.map(lang=>[lang,label+' '+lang]));

function fixture(){
 const records=Array.from({length:56},(_,i)=>({
  id:id(i),title:'Cup '+i,title_translations:{...titles('Cup '+i),...(i===1?{fr:'adult film'}:{})},
  category:i%4?'game':'sports',original_language:'ko',created_at:'2026-10-01',tier_preset_order:i,
  tier_preset_title_translations:titles('Tier '+i),tier_preset_thumbnail_url:i%2?'https://img.test/'+i:'',
  data:[{id:String(i),image:'https://img.test/first/'+i}]
 }));
 const settings=records.map((row,i)=>({
  source_worldcup_id:row.id,enabled:true,sort_order:i,
  title_translations:{...titles('Board '+i),ko:i===0||i===52?'고양이 '+i:'나무 '+i}
 }));
 const scores=records.flatMap((row,i)=>['tier','nine'].map(kind=>({
  kind,source:row.id,score:records.length-i,added:new Date(1700000000000+i*86400000).toISOString()
 })));
 const logs=[];
 const client={fail:false,from(table){
  let fields='',ids,range=[],eq={},deleted=false;
  return {
   select(x){fields=x;return this;},order(){return this;},range(...r){range=r;return this;},
   is(k,v){deleted=k==='deleted_at'&&v===null;return this;},limit(){return this;},
   eq(k,v){eq[k]=v;return this;},in(k,v){ids=v;return this;},contains(){return this;},
   abortSignal(){
    logs.push({table,fields,ids,deleted,eq});
    let data=[];
    if(table==='worldcup_tier_preset_cards'){
     data=records.filter(row=>!eq.id||eq.id===row.id).map(row=>
      Object.fromEntries(fields.split(',').map(k=>[k,row[k]])));
    }
    if(table==='top_nine_templates'){
     data=settings.map((r,i)=>{
      const cup=records[i];
      if(fields.includes('ko:title_translations->ko')){
       return {source_worldcup_id:r.source_worldcup_id,enabled:true,sort_order:r.sort_order,ko:r.title_translations.ko,
        cup:{id:cup.id,category:cup.category,created_at:cup.created_at,title:cup.title,ko:cup.title_translations.ko}};
      }
      return {...r,cup};
     });
    }
    if(table==='top_nine_template_categories')data=[{source_worldcup_id:id(8),category:'music'}];
    if(table==='worldcups'){
     if(client.fail && (eq['settings.enabled']||eq.is_tier_preset))return {error:{code:'PGRST200'}};
     data=records.map((row,i)=>({...row,settings:settings[i],preview:row.data[0],image:row.data[0].image}))
      .filter(row=>ids.includes(row.id)).reverse();
    }
    if(range.length)data=data.slice(range[0],range[1]+1);
    return {data};
   }
  };
 }};
 const admin={rpc:()=>({data:{count:scores.length,items:scores}})};
 return {dir:createDirectory(client,admin),client,logs,cup:{...records[0],top_nine_title_translations:settings[0].title_translations}};
}

for(const kind of ['tier','nine']){
 test(kind+' related pages preserve ranked links, labels and image fallbacks across all languages',async()=>{
  const current=fixture(),full=fixture();
  await full.dir[kind]();
  for(const lang of LANGUAGES){
   const load=f=>discovery.load(f.client,f.cup,kind,lang,f.dir);
   const [a,b]=await Promise.all([load(current),load(full)]);
   assert.equal(a.templates.length,12);
   assert.deepEqual(a,b);
   if(kind==='nine')assert.ok(a.templates[0].href.endsWith(id(52)));
  }
  const reads=current.logs.filter(r=>r.table==='worldcups');
  assert.ok(reads.length>0);
  assert.ok(reads.every(r=>r.deleted&&r.ids.length===12&&r.eq[kind==='tier'?'is_tier_preset':'settings.enabled']));
  const indexes=current.logs.filter(r=>r.table===(kind==='tier'?'worldcup_tier_preset_cards':'top_nine_templates'));
  assert.equal(indexes.length,1);
  if(kind==='tier')assert.equal(indexes[0].fields,'id,category');
  else assert.doesNotMatch(indexes[0].fields,/title_translations[,) ]|thumbnail/);
 });
 test(kind+' directory keeps page boundaries, mature demotion, category and highlight flags',async()=>{
  const small=fixture(),large=fixture();
  await large.dir[kind]();
  for(const sort of ['popular','latest']){
   for(const category of kind==='tier'?['all','game']:['all']){
    for(const page of [1,2,5]){
     for(const lang of LANGUAGES){
      const args=[kind,lang,category,page,sort];
      assert.deepEqual(await small.dir.list(...args),await large.dir.list(...args));
     }
    }
   }
  }
  const windows=small.logs.filter(r=>r.table==='worldcups');
  assert.ok(windows.length && windows.length<=12);
  assert.ok(windows.every(r=>r.ids.length<=24 && !r.fields.includes('preview:data')));
  if(kind==='tier')assert.deepEqual(await small.dir.sitemap(),await large.dir.sitemap());
 });
 test(kind+' missing card relationship retries with the original catalogue',async()=>{
  const broken=fixture(),full=fixture();
  broken.client.fail=true;
  await full.dir[kind]();
  const load=f=>discovery.load(f.client,f.cup,kind,'ko',f.dir);
  assert.deepEqual(await load(broken),await load(full));
  assert.ok(broken.dir.warm(kind));
 });
}

test('compact public counts preserve ties, translations, totals and HTML including removed candidates',async()=>{
 const cup={id:id(1),data:[{id:'1',name:'A',name_translations:titles('First')},{id:'2',title:'B'}]};
 const rows=['2','1','removed'].map((candidate_id,i)=>({
  candidate_id,name:'Legacy '+i,win_count:2,total_games:6,match_count:5,match_wins:3
 }));
 const client={rpc:()=>({select:fields=>({abortSignal:()=>({data:rows.map(row=>
  Object.fromEntries(fields.split(',').map(field=>{const [key,source=key]=field.split(':');return [key,row[source]];})))})})})};
 const a=await loadPublicStats(client,cup);
 assert.equal(a.status,'ready');
 assert.ok(!Object.hasOwn(a.rows[0],'name'));
 for(const lang of LANGUAGES){
  assert.deepEqual(entryRanking(cup,a.rows,lang),entryRanking(cup,rows,lang));
  assert.equal(renderPublicStats(cup,lang,a),renderPublicStats(cup,lang,{...a,rows}));
 }
 delete cup.data[1].title;
 assert.deepEqual((await loadPublicStats(client,cup)).rows,rows);
});
