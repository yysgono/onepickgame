const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createSearch} = require('../home-search.cjs');
const {LANGUAGES} = require('../src/seo/sitePaths');

const cup = {
  id: 'mc', title: 'Minecraft Mobs Ranking', original_language: 'en',
  title_translations: {ko:'마인크래프트 몬스터 이상형 월드컵', ja:'マインクラフト 人気モブ'},
  is_tier_preset:true,
  tier_preset_title_translations: {en:'Minecraft Mob Tier List', ko:'마인크래프트 몹 티어표'}
};
const template = {id:'mc',top_nine_title_translations:{en:'My Top 9 Minecraft Mobs',ko:'최애 마인크래프트 몹 구절판'}};
function fixture(data, plays = new Map(), lookupNames) {
  const cache = new Map(), reads = [];
  const search = createSearch(async (kind, fields) => {
    reads.push(kind);
    assert.doesNotMatch(fields, /(^|,)(data|slots|candidates|user_id|email|password)(,|$)/);
    return {rows:data[kind] || []};
  }, (key, load) => {
    if (!cache.has(key)) cache.set(key,load());
    return cache.get(key);
  }, async () => () => ({}), async () => plays, lookupNames);
  async function run(q, lang='en', kind='', offset='0') {
    const headers = {};
    const result = await search({query:{lang,q,kind,offset}}, {
      setHeader:(k,v)=>{ headers[k]=v; }, json:d=>d
    });
    assert.equal(headers['X-Robots-Tag'],'noindex');
    assert.equal(headers['Cache-Control'],'no-store');
    assert.equal(result.partial,false);
    return result.groups.flatMap(g=>g.rows);
  }
  return {run, reads, expire:kind=>cache.delete('home-search:'+kind)};
}

test('idol preset cards use the short Korean labels after matching the full titles',async()=>{
  for (const [name, alias] of [['여자 아이돌','여돌'], ['남자 아이돌','남돌']]) {
    const ko = '최애 ' + name + ' ' + alias + ' 구절판 만들기';
    const translations = {ko, en:'My Top 9 K-Pop Idols'};
    const {run} = fixture({
      worldcup:[{id:'idol', title:'Music', original_language:'en'}],
      templates:[{id:'idol',top_nine_title_translations:translations}],
      nine:[{id:'custom',source_worldcup_ids:['idol'],title:ko,title_is_custom:true}]
    });
    for (const query of [alias, name, ko]) {
      const rows = await run(query,'ko','nine');
      assert.equal(rows.find(r=>r.href==='/ko/mytop9/templates/idol')?.label,'최애 '+alias+' 구절판 만들기');
      assert.equal(rows.find(r=>r.href==='/ko/mytop9/custom')?.label,ko);
    }
    assert.equal((await run(name,'en','nine')).find(r=>r.template)?.label,translations.en);
    assert.equal(translations.ko,ko);
  }
});

test('Korean query on English home matches translations but retains English titles and URLs',async()=>{
  const quiz = {id:'q',title:'Guess the Minecraft Mob',original_language:'en',
    title_translations:{ko:'마인크래프트 몹 이름 맞히기'},content_languages:['ko','en']};
  const f=fixture({
    worldcup:[cup],templates:[template],
    quiz:[quiz,{...quiz,id:'unplayable',original_language:'ko',content_languages:['ko']}],
    tier:[{id:'t',source_worldcup_id:cup.id,title:'Minecraft Mob Tier List - player',tier_labels:{_originalLanguage:'en'}}],
    nine:[{id:'b',source_worldcup_ids:[cup.id],title:'My Top 9 Minecraft Mobs - player'},
          {id:'custom',source_worldcup_ids:[cup.id],title:'My picks',title_is_custom:true}]
  });
  const found=await f.run('마인 크래프트');
  assert.equal(found.length,6);
  assert.equal(new Set(found.map(r=>r.href)).size,6);
  assert(found.every(r=>r.href.startsWith('/en/') && r.label.includes('Minecraft')));
  assert(found.some(r=>r.href==='/en/select-round/mc' && r.label===cup.title));
  assert.equal(found.filter(r=>r.template).length,2);
  assert.equal((await f.run('マインクラフト','en','worldcup'))[0].label,cup.title);
  assert.equal((await f.run('ＭＩＮＥＣＲＡＦＴ','ko','worldcup'))[0].label,cup.title_translations.ko);
  assert.equal(f.reads.length,5);
});

test('match every language with no duplicate rows, even when a shared word starts a third translation',async()=>{
  const titles=Object.fromEntries(LANGUAGES.map((lang,i)=>[lang,'label-'+lang+'-end '+i]));
  const {run}=fixture({worldcup:[{id:'all',original_language:'en',title:titles.en,title_translations:JSON.stringify(titles)},
    {id:'shared',original_language:'ko',title:'마인크래프트 퀴즈',title_translations:{en:'Guess the Minecraft Mob',hi:'Minecraft मॉब'}}]});
  for (const code of LANGUAGES) {
    const rows=await run('label-'+code+'-end',code==='en'?'ja':'en','worldcup');
    assert.deepEqual(rows.map(x=>x.label),[titles[code==='en'?'ja':'en']]);
    assert.deepEqual((await run('label',code,'worldcup')).map(x=>x.label),[titles[code]]);
  }
  assert.equal((await run('Minecraft','ko','worldcup'))[0].label,'마인크래프트 퀴즈');
});

test('popularity precedes pagination and repeated translations count once',async()=>{
  const worldcup=Array.from({length:7},(_,i)=>({...cup,id:String(i)}));
  const f=fixture({worldcup},new Map(worldcup.map((c,i)=>[c.id,i])));
  const first=await f.run('마인크래프트','en','worldcup');
  const rest=await f.run('마인크래프트','en','worldcup','5');
  assert.equal(first.length,5);
  assert.deepEqual(first.concat(rest).map(x=>x.href.split('/').pop()),['6','5','4','3','2','1','0']);
  assert.deepEqual(f.reads,['worldcup']);
});

test('template changes invalidate both template and inherited board titles',async()=>{
  const data={worldcup:[cup],templates:[template],nine:[{id:'b',source_worldcup_ids:['mc'],title:'My Top 9 Minecraft Mobs - user'}]};
  const f=fixture(data);
  assert.equal((await f.run('최애 마인크래프트','en','nine')).length,2);
  data.templates=[{...template,top_nine_title_translations:{...template.top_nine_title_translations,ko:'새로운 취향표'}}];
  f.expire('templates');
  assert.equal((await f.run('최애 마인크래프트','en','nine')).length,0);
  assert.equal((await f.run('새로운 취향표','en','nine')).length,2);
});

test('custom titles stay independent and translated random pick pages are searchable',async()=>{
  const {run}=fixture({worldcup:[cup],templates:[template],tier:[
    {id:'custom',title:'Separate title',source_worldcup_id:'mc',tier_labels:{_customPublicTitle:'Separate title',_titleTranslations:{ko:'나만의 등급표'}}}
  ]});
  assert.equal((await run('마인크래프트','en','tier')).length,1);
  assert.equal((await run('나만의 등급표','en','tier'))[0].href,'/en/tier-list/custom');
  const [linked] = await run('몬스터 이상형 월드컵','en','nine');
  assert.equal(linked.label, template.top_nine_title_translations.en);
  assert.equal(linked.href, '/en/mytop9/templates/mc');
  assert((await run('디저트 추천 룰렛','en','random')).some(r=>r.template && r.label==='Dessert roulette'));
  assert((await run('사다리 타기','ja','random')).some(r=>r.href==='/ja/random-pick/ladder'));
});

test('source-only matches retain template names and do not leak into custom works',async()=>{
  const f=fixture({worldcup:[cup],templates:[template],nine:[{id:'x',title:'Custom',title_is_custom:true,source_worldcup_ids:['mc']}]});
  const hits=await f.run('몬스터','en');
  assert.deepEqual(hits.filter(r=>r.template).map(r=>r.label).sort(),
    [cup.tier_preset_title_translations.en,template.top_nine_title_translations.en].sort());
  assert.equal(hits.length,3);
  assert.equal((await f.run('몹','ko','nine')).length,1);
  assert.equal(f.reads.length,5);
});
test('novel page and book preset are distinct, scoped to public sources',async()=>{
  const novel={id:'2f45d825-dbd7-4645-8c81-bc9faf44b1bf',title:'Best Novel Bracket',title_translations:{ko:'소설 이상형 월드컵'}};
  const book={id:'e2b48f98-cd16-47b8-ae70-a27c93a9034c',title:'Best Books',title_translations:{ko:'인생 책 이상형 월드컵'}};
  const settings={id:book.id,top_nine_title_translations:{ko:'최애 책 구절판 만들기',en:'My Top 9 Books Template'}};
  const f=fixture({worldcup:[novel,book,{...novel,id:'other'}],templates:[settings]});
  for(const lang of ['ko','en']){
    const hits=await f.run('소설',lang,'nine');
    assert.deepEqual(hits.map(r=>r.label),lang==='en'?['My Top 9 Novels','My Top 9 Books Template']:['최애 소설 구절판 만들기','최애 책 구절판 만들기']);
    assert.deepEqual(hits.map(r=>r.href),[novel,book].map(c=>'/'+lang+'/mytop9/templates/'+c.id));
    assert.equal((await f.run('인생 책',lang,'nine')).length,1);
  }
  assert.deepEqual(await fixture({templates:[settings]}).run('소설','ko','nine'),[]);
});

test('whole words outrank embedded title hits and popular candidate hits before pagination', async () => {
  const names = ['야구 퀴즈','오늘의 야구!','최애 야구','야구 순위','야구 테스트','나의 야구','프로야구','간식'];
  const worldcup = names.map((title, i) => ({id:String(i),title,original_language:'ko'}));
  const plays = new Map(worldcup.map((row,i) => [row.id,i]));
  const f = fixture({worldcup},plays,async () => new Set(['7']));
  const found = (await f.run('야구','ko','worldcup')).concat(await f.run('야구','ko','worldcup','5'));
  assert.deepEqual(found.map(row => row.label), names.slice(0,6).reverse().concat(names.slice(6)));
});

test('tier query aliases find the published preset and result without changing their titles',async()=>{
  const {tierAliasSource}=require('../src/utils/tierSearchAliases');
  const id='f36ba254-140f-4153-b551-e0df5c90674d';
  const f=fixture({worldcup:[{...cup,id,tier_preset_title_translations:{en:'JAV Actresses Tier List Maker',ja:'AV女優Tier表メーカー'}}],
    tier:[{id:'t',source_worldcup_id:id,title:'Favorite list',tier_labels:{}}]});
  for (const q of ['adult star tier list','av女優 tier','jav tier list','av女優 ティア表']){
    assert.equal(tierAliasSource(q),id);
    const found=await f.run(q,'en','tier');
    assert(found.some(x=>x.href==='/en/tier-list/create/'+id));
    assert(found.some(x=>x.href==='/en/tier-list/t'));
  }
  assert.equal(tierAliasSource('Java tier list'),null);
});

test('tier preset RPC keeps its internal deletion filter and ordinary lists keep theirs',async()=>{
  const {loadTierSourcePage}=require('../src/utils/tierSourcePage');
  const calls=[];
  const query={
    select(){return this},order(){return this},range(){return {data:[]}},
    eq(k,v){calls.push([k,v]);return this},is(k,v){calls.push([k,v]);return this},or(){return this}
  };
  const client={rpc(name){calls.push(name);return query},from(table){calls.push(table);return query}};
  await loadTierSourcePage(client,{filter:'test',term:'롤'});
  await loadTierSourcePage(client,{filter:'test'});
  await loadTierSourcePage(client,{filter:'test',term:'av女優 ティア表'});
  assert.deepEqual(calls,['title_ranked_tier_sources','worldcups',['deleted_at',null],'worldcup_tier_preset_cards',['id','f36ba254-140f-4153-b551-e0df5c90674d']]);
});

test('KBO finds translated baseball titles in the UI language without joining unrelated words', async()=>{
  const titles=Object.fromEntries(LANGUAGES.map(code=>[code,code+' Baseball']));
  Object.assign(titles,{ko:'한국 야구 선수 퀴즈',es:'Jugadores de la KBO'});
  const rows=[{id:'baseball',title:titles.ko,original_language:'ko',title_translations:titles},
    {id:'football',title:'축구',title_translations:{id:'Turnamen GOAT Sepak Bola'}},
    {id:'boy',title:'PICK BOY'},{id:'pop',title:'음악',title_translations:{id:'Tebak Boy Group'}}];
  const f=fixture({worldcup:rows,quiz:rows.map(r=>({...r,content_languages:LANGUAGES}))});
  for(const lang of LANGUAGES){
    const hits=await f.run('ＫＢＯ',lang);
    assert.deepEqual(hits.map(r=>r.label),[titles[lang],titles[lang]]);
    assert.deepEqual(hits.map(r=>r.href),['/'+lang+'/select-round/baseball','/'+lang+'/quiz/baseball']);
  }
  const g=fixture({worldcup:[...rows,{id:'one',title:'One Piece'},{id:'kbo',title:'KBO 구단'}]},new Map([['baseball',999]]));
  assert.equal((await g.run('onepiece','ko','worldcup'))[0].label,'One Piece');
  assert.deepEqual((await g.run('kbo','ko','worldcup')).map(r=>r.label),['KBO 구단',titles.ko]);
});
