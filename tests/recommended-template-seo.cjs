const {test}=require('node:test');
const assert=require('node:assert/strict');
const {koreanPresetTitle}=require('../src/seo/koreanPresetTitle');
const {templateHeading}=require('../src/components/topNine/templateIntroCore');
const {tierMakerMetadata}=require('../src/seo/tierMakerMetadata');
const {windowFor}=require('../src/components/catalog/order');
const {relatedTiers}=require('../src/seo/templateDiscovery');
const pages=require('../src/seo/templatePages');
const labels=require('../src/components/catalog/labels.json');
const id=i=>'11111111-1111-4111-8111-'+String(i).padStart(12,'0');

test('Korean recommendations preserve the original topic and avoid accidental or repeated aliases',()=>{
 for (const [label,term] of [['브롤스타즈 스킨','브롤'],['롤 챔피언','리그 오브 레전드'],['동물의 숲 주민','동숲'],['마인크래프트 몹','마크'],['블루 아카이브 학생','블아'],['여자 아이돌','여돌'],['냥코대전쟁 아군','냥코']]){
  const cup={id:id(1),title:label,top_nine_title_translations:{ko:label+' 구절판'},tier_preset_title_translations:{ko:label+' 티어표'}};
  assert.equal(templateHeading(cup,'ko'),label+' 구절판');
  const nine=templateHeading({...cup,top_nine_recommended:true},'ko');
  const tier=tierMakerMetadata({...cup,is_tier_preset:true},'ko').title;
  for(const value of [nine,tier]){
   assert(value.includes(term)&&value.includes(label.split(' ')[0]));
   assert.equal(koreanPresetTitle(value),value);
  }
 }
 assert(!koreanPresetTitle('브롤스타즈 챔피언').includes('리그 오브 레전드'));
 for (const text of ['치이카와(먼작귀)','국힙 원탑 힙합 래퍼','마크 저커버그','배틀그라운드 배그 무기','남자 아이돌(남돌)','미드 라이너','롤토체스 (TFT) 전설이'])assert.equal(koreanPresetTitle(text),text);
 assert.equal(tierMakerMetadata({is_tier_preset:true,title:'공룡 티어표 만들기 – 내가 좋아하는 공룡 순위'},'ko').title,'공룡 티어표 만들기 – 내가 좋아하는 공룡 순위 | 원픽게임');
});
test('every supported locale keeps its own localized headings and crawlable page links',()=>{
 assert.equal(Object.keys(labels).length,20);
 for(const [lang,words] of Object.entries(labels)){
  const title='마인크래프트 '+lang;
  const cup={id:id(1),title,is_tier_preset:true,top_nine_recommended:true,top_nine_title_translations:{[lang]:title},tier_preset_title_translations:{[lang]:title}};
  assert.equal(templateHeading(cup,lang).includes('(마크)'),lang==='ko');
  assert.equal(tierMakerMetadata(cup,lang).title.includes('(마크)'),lang==='ko');
  for(const kind of ['nine','tier']){
   const menu=pages({sort:'popular',page:2,pages:30},words[kind],n=>'/'+lang+'/'+kind+'/'+n,s=>s);
   assert.equal(menu.match(/<a /g).length,29);
   assert(menu.includes('/'+lang+'/'+kind+'/30"'));
   assert(menu.includes('aria-current="page">2'));
  }
 }
 assert.equal(pages({sort:'latest',pages:2}),'');
 assert.equal(pages(null),'');
});
test('links reach all public recommendations beyond the first 30 without changing popularity order',()=>{
 for(const [total,expected] of [[365,30],[332,27]]){
  const rows=Array.from({length:total},(_,i)=>({id:id(i),order:i,category:'game',views:total-i}));
  const ordered=[];
  for(let n=1;n<=expected;n++){
   const result=windowFor(rows,'all',n);
   assert.equal(result.pages,expected);
   ordered.push(...result.templates);
  }
  assert.deepEqual(ordered,rows);
  const seen=new Set();
  for(const cup of rows){
   const related=relatedTiers(rows,cup);
   assert(!related.includes(cup));
   related.slice(0,5).forEach(row=>seen.add(row.id));
  }
  assert.equal(seen.size,total);
 }
});
