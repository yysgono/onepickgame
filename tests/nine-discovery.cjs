const {test}=require('node:test');
const assert=require('node:assert/strict');
const {layout}=require('../src/components/topNine/nineDiscovery');
const {listText}=require('../src/components/topNine/templateListing');
const {templateHeading,templatePageIntro}=require('../src/components/topNine/templateIntroCore');
const {renderTopNineHtml}=require('../top-nine-routes.cjs');
const {renderTemplateHtml}=require('../top-nine-template-routes.cjs');
const labels=require('../src/components/topNine/categoryLabels.json');
const origin='https://www.onepickgame.com';
const shell='<html><head></head><body><div id="root"></div></body></html>';
const data=Array.from({length:14},(_,i)=>({name:'Pick '+i,image:'https://example.org/'+i+'.jpg'}));
const sample=title=>({id:'00000000-0000-4000-8000-000000000001',title,top_nine_recommended:true,
 top_nine_title_translations:{ko:title},data});
test('Recommended subjects use relevant Korean terms without editing originals or ordinary boards',()=>{
 for(const [label,term] of [['애니 여캐','여자 캐릭터'],['애니 남캐','남자 캐릭터'],['한국 드라마','한드'],
   ['버튜버','버추얼 유튜버'],['웹툰 여주','여자 주인공'],['카카오페이지 웹툰','카카페'],['국힙 힙합 래퍼','한국 힙합']]){
  const cup=sample(label+' 구절판'),before=JSON.stringify(cup);
  const heading=templateHeading(cup,'ko'),intro=templatePageIntro(cup,'ko');
  assert((heading+intro).includes(term),label);
  assert.equal(JSON.stringify(cup),before);
  assert.equal(templateHeading({...cup,top_nine_recommended:false},'ko'),cup.title);
 }
 for(const [full,short] of [['여자 아이돌','여돌'],['남자 아이돌','남돌']]){
  const intro=templatePageIntro(sample('최애 '+full+' '+short+' 구절판 만들기'),'ko');
  assert(intro.startsWith('최애 '+short+' 구절판 · '+full));
  assert.equal(intro.split(full).length,2);
 }
 assert(!templateHeading(sample('브롤스타즈 구절판'),'ko').includes('리그 오브 레전드'));
 assert.match(templatePageIntro(sample('최애 치어리더 구절판'),'ko'),/14명 중 9명/);
 assert.match(templatePageIntro(sample('인생 영화 구절판'),'ko'),/14편 중 9편/);
 assert.doesNotMatch(templatePageIntro({...sample('포켓몬 카드 구절판'),data:data.slice(0,7)},'ko'),/게임으로/);
});
test('20 locales serve the same public intro, localized details and category pagination in HTML',()=>{
 assert.equal(Object.keys(labels).length,20);
 for(const [lang,topics] of Object.entries(labels)){
  const title='Example '+lang;
  const cup={...sample(title),top_nine_title_translations:{[lang]:title}};
  const intro=templatePageIntro(cup,lang);
  assert.match(intro,/14/);
  assert(intro.includes(lang==='ko'?'3×3':layout[lang]));
  const html=renderTemplateHtml(shell,origin,lang,cup);
  assert(html.includes('<p>'+intro+'</p>'));
  assert(html.includes('name="description" content="'+intro+'"'));
  const seen=new Set();
  for(const category of Object.keys(topics).filter(key=>key!=='all')){
   const text=listText(lang,category,1,[cup]);
   assert(text.intro.includes(title));
   assert(!/undefined|\{\w+\}/.test(text.intro));
   seen.add(text.intro);
   const listing=renderTopNineHtml(shell,origin,lang,{category,templates:[cup],directory:{sort:'popular',page:1,pages:4}});
   assert(listing.includes('/'+lang+'/mytop9?category='+category+'&amp;page=4"'));
   assert(listing.includes('/'+lang+'/mytop9/templates/'+cup.id+'"'));
  }
  assert.equal(seen.size,11);
 }
});
