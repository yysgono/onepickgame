const {test}=require('node:test');
const assert=require('node:assert/strict');
const {LANGUAGES}=require('../src/seo/sitePaths');
const {searchTerm,popularTerms,homeSuggestions}=require('../src/seo/homeSearchTerms');
const {showCup,showWork}=require('../src/seo/homeExposure');
const home=require('../src/seo/platformHome');
const fixture=require('./platform-home-fixtures.cjs');
const id='f36ba254-140f-4153-b551-e0df5c90674d';
const source={...fixture.cup,id,title:'Adult Film Star Bracket',title_translations:{ko:'19 배우 이상형 월드컵 야함'},is_tier_preset:true};
test('Direct search stays intact and suggestions discard adult terms before ranking',()=>{
 for(const lang of LANGUAGES){
  const terms=['야한','ＰＯＲＮ','JAV','야동','성인 배우','Java','브롤스타즈','F1'];
  assert.equal(searchTerm('porn'),'porn');
  assert.equal(searchTerm('야한'),'야한');
  assert.deepEqual(popularTerms(terms.map(query=>({query,count:14})),lang),terms.slice(5));
  assert.equal(homeSuggestions(lang,terms).terms[0].word,'Java');
  assert.equal(homeSuggestions(lang,['porn']).ranked,false);
 }
});
test('Automatic placements exclude known adult sources in all languages',async()=>{
 assert.equal(showCup(source),false);
 assert.equal(showCup({href:'/ko/select-round/'+id,label:source.title}),false);
 assert.equal(showCup({...source,id:fixture.other}),false);
 assert.equal(showWork({title:'JAV Actresses Tier List Maker'}),false);
 assert.equal(showWork({title:'Top 9'},[id]),false);
 const base=fixture.tables.tier_lists[0];
 const rows=Array.from({length:7},(_,n)=>({...base,id:fixture.other.slice(0,-1)+n,view_count:20-n,source_worldcup_id:n===2?id:fixture.id}));
 const client=fixture.client(new Set(),{worldcups:[source,fixture.cup],platform_worldcup_cards:[source],get_worldcup_play_counts:[{cup_id:id,play_count:10}],tier_list_home_cards:rows});
 const load=home.makeLoader(client);
 for(const lang of LANGUAGES){
  const data=await load(lang);
  const tier=data.groups[2];
  assert.ok(!data.groups[0].rows.some(r=>r.href.endsWith('/'+id)));
  assert.equal(tier.rows.length,5);
  assert.equal(tier.nextOffset,6);
  const html=home.render(data,lang);
  assert.ok(!html.includes('/tier-list/create/'+id));
  assert.ok(!html.includes('/tier-list/'+rows[2].id));
  const next=await load(lang,{kind:'tier',offset:tier.nextOffset});
  assert.deepEqual(next.groups[2].rows.map(r=>r.href.split('/').pop()),rows.slice(6).map(r=>r.id));
 }
});
