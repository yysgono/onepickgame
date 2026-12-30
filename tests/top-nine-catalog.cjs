const {test} = require('node:test');
const assert = require('node:assert/strict');
const {loadCatalog, relatedTemplates, clearCatalog} = require('../src/components/topNine/templateCatalog');
const {readListing, readTemplateRows} = require('../src/components/topNine/templateListing');
const {templatePageIntro} = require('../src/components/topNine/templateIntroCore');
const languages = Object.keys(require('../src/components/topNine/copy.json'));

const id = n => '12345678-1000-4000-8000-' + String(n).padStart(12, '0');
function fixture() {
  const rows = Array.from({length: 64}, (_, i) => ({
    id: id(i), title: 'Game ' + i, category: 'game',
    top_nine_title_translations: {ko: '구절판 ' + i, ja: 'ゲーム ' + i}
  }));
  rows[0].category = 'korea';
  rows[1].category = 'anime_manga';
  rows[2].category = 'sports';
  rows[61].category = 'korea';
  rows[62].enabled = false;
  rows[63].unlisted = true;
  const assignments = [
    {source_worldcup_id: id(2), category:'games'},
    {source_worldcup_id: id(60), category:'person'}
  ];
  const offsets = [];
  const db = {
    rpc(name, params) {
      if (name === 'opg_nine_ranked_sources') return {error: {code:'PGRST202'}};
      assert.equal(name, 'search_top_nine_sources');
      assert.equal(params.p_recommended, true);
      offsets.push(params.p_offset);
      if (this.failAt === params.p_offset) return {error: Error('offline')};
      return {data: rows.slice(params.p_offset, params.p_offset + 30)};
    },
    from(table) {
      if (table === 'top_nine_template_categories') {
        return {select() {return this;}, order() {return this;}, range() {return {data:assignments};}};
      }
      if (table === 'top_nine_thumbnails') {
        return {select() {return this;}, in(key, ids) {
          assert.ok(ids.length <= 30);
          return {data:[]};
        }};
      }
      assert.equal(table, 'top_nine_category_cards');
      return {select() {return this;}, in() {return this;}, order() {return this;}, range() {return {data:[]};}};
    }
  };
  return {db, rows, assignments, offsets};
}

test('old and new presets share a complete catalogue, grouped by saved category first', async () => {
  const {db, rows, assignments, offsets} = fixture();
  const [catalog, people, anime] = await Promise.all([
    loadCatalog(db), readListing(db, 'celebrities', 1), readListing(db, 'anime', 1)
  ]);
  assert.deepEqual(offsets, [0, 30, 60]);
  assert.equal(catalog.rows.length, 62);
  assert.deepEqual(people.templates.map(r => r.id), [id(0), id(60), id(61)]);
  assert.deepEqual(anime.templates.map(r => r.id), [id(1)]);
  const linkIds = relatedTemplates(catalog, rows[0]).map(row => row.id);
  assert.deepEqual(linkIds.slice(0, 2), [id(60), id(61)]);
  assert.equal(new Set(linkIds).size, 12);
  assert.ok(!linkIds.includes(id(0)));
  assert.deepEqual(linkIds, relatedTemplates(catalog, rows[0]).map(r => r.id));
  const page1 = await readListing(db, 'games', 1);
  const page2 = await readListing(db, 'games', 2);
  assert.ok(page1.hasNext && !page2.hasNext);
  assert.equal(new Set([...page1.templates, ...page2.templates].map(r => r.id)).size, 58);
  assert.ok(page1.templates.some(row => row.id === id(2)));
  const search = await readTemplateRows(db, 'celebrities', 0, undefined, 'ゲーム 61');
  assert.deepEqual(search.templates.map(r => r.id), [id(61)]);
  assert.equal(offsets.length, 3);
  assignments.push({source_worldcup_id:id(0), category:'kpop'});
  clearCatalog(db);
  assert.equal((await readListing(db, 'kpop', 1)).templates[0].id, id(0));
});

test('category searches keep server ranking across pages, languages and thumbnail overrides', async () => {
  const {db,rows,offsets}=fixture();
  const ranks=rows.slice(0,61).reverse();
  const calls=[];
  db.rpc=(name,params)=>{
    assert.equal(name,'opg_nine_ranked_sources');
    assert.equal(params.p_category,'celebrities');
    assert.equal(params.p_recommended,true);
    assert.equal(params.p_query,'ゲーム');
    calls.push(params.p_offset);
    return {data:ranks.slice(params.p_offset,params.p_offset+31)};
  };
  db.from=table=>{
    assert.equal(table,'top_nine_thumbnails');
    return {select(){return this;},in(key,ids){
      assert(ids.length<=30);
      return {data:[{source_worldcup_id:ids[0],image_url:'custom.webp'}]};
    }};
  };
  const seen=[];
  for (const start of [0,30,60]) {
    const page=await readTemplateRows(db,'person',start,null,'ゲーム');
    assert.equal(page.hasNext,start<60);
    assert.equal(page.templates[0].thumbnail,'custom.webp');
    seen.push(...page.templates.map(row=>row.id));
  }
  assert.deepEqual(seen,ranks.map(row=>row.id));
  assert.deepEqual(calls,[0,30,60]);
  assert.deepEqual(offsets,[]);
  db.rpc=()=>({error:new Error('timeout')});
  await assert.rejects(readTemplateRows(db,'games',0,null,'search'),/timeout/);
});

test('older RPC responses need only one category lookup for unassigned sources', async () => {
  const {db, rows} = fixture();
  const from = db.from;
  const batches = [];
  db.from = table => {
    if (table !== 'worldcups') return from(table);
    return {
      select(fields) {assert.equal(fields, 'id,category'); return this;},
      is() {return this;},
      in(key, ids) {
        batches.push(ids);
        return {data: ids.map(value => rows.find(row => row.id === value))};
      }
    };
  };
  const rpc = db.rpc;
  db.rpc = (name, params) => ({
    data: rpc(name, params).data.map(row => ({...row, category: undefined}))
  });
  const people = await readListing(db, 'celebrities', 1);
  const anime = await readListing(db, 'anime', 1);
  assert.deepEqual(people.templates.map(row => row.id), [id(0), id(60), id(61)]);
  assert.deepEqual(anime.templates.map(row => row.id), [id(1)]);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 60);
  assert.ok(!batches[0].includes(id(2)));
});

test('a failed second page leaves usable links and retries on the next load', async () => {
  const {db, offsets} = fixture();
  db.failAt = 30;
  const partial = await loadCatalog(db);
  assert.ok(partial.partial);
  assert.equal(partial.rows.length, 30);
  db.failAt = -1;
  assert.equal((await loadCatalog(db)).rows.length, 62);
  assert.deepEqual(offsets, [0, 30, 0, 30, 60]);
});

test('localized introductions use selected names and count playable entries only', () => {
  const candidates = Array.from({length: 15}, (_, i) => ({
    name: 'Player ' + i, image:'https://example.com/' + i + '.jpg', name_translations:{ja:'選手' + i}
  }));
  const cup = {title:'Team', category:'korea', top_nine_title_translations:{ko:'치어리더 구절판'},
    data:[{name:'no media'}, ...candidates], intro_sources:[5,3,7,10].map(n => candidates[n].image)};
  assert.match(templatePageIntro(cup, 'ko'), /치어리더.*Player 5, Player 3, Player 7, Player 10 등 후보 15명/);
  assert.match(templatePageIntro(cup, 'ja'), /選手5、選手3、選手7、選手10/);
  for (const lang of languages) {
    const intro = templatePageIntro(cup, lang);
    assert.match(intro, /15/);
    assert.doesNotMatch(intro, /undefined|no media|\{\w+\}/);
    const small = templatePageIntro({...cup, data:candidates.slice(0,8)}, lang);
    const full = templatePageIntro({...cup, data:candidates.slice(0,9)}, lang);
    assert.notEqual(small, full);
    assert.doesNotMatch(small + full, /게임으로|play to|undefined|\{\w+\}/);
  }
});

test('paired idol recommendations stay in the approved K-pop pool and keep original titles',()=>{
 const {templateSearchTitle,templatePageTitle}=require('../src/components/topNine/templateIntroCore');
 const {recommendationTitle}=require('../src/components/topNine/templateCatalog');
 const data=Array.from({length:9},(_,i)=>({image:'https://example.com/'+i+'.jpg'}));
 const entries=['최애 여자 아이돌 여돌 구절판 만들기','아이돌 직캠','최애  남자 아이돌 남돌 구절판 만들기'].map((ko,i)=>({
   id:id(i),template_category:'kpop',top_nine_title_translations:{ko,en:'Idols '+i},data
 }));
 const [girl,other,boy]=entries;
 assert.equal(templateSearchTitle(boy,'ko'),'최애 남돌 구절판 만들기 – 남자 아이돌 9명 고르기');
 assert.equal(templatePageTitle(boy,'ko'),boy.top_nine_title_translations.ko);
 assert.equal(templateSearchTitle(boy,'en'),'Idols 2');
 assert.equal(templateSearchTitle(other,'ko'),'아이돌 직캠');
 assert(!templateSearchTitle({...boy,data:data.slice(0,8)},'ko').includes('9명'));
 assert.equal(recommendationTitle(boy.top_nine_title_translations.ko,'ko'),'최애 남돌 구절판 만들기');
 assert.equal(recommendationTitle('내 최애 남자 아이돌 남돌 구절판 만들기','ko'),'내 최애 남자 아이돌 남돌 구절판 만들기');
 const catalog={rows:entries,assigned:new Map()};
 assert.equal(relatedTemplates(catalog,girl)[0].id,boy.id);
 assert.equal(relatedTemplates(catalog,boy)[0].id,girl.id);
 assert.deepEqual(relatedTemplates({...catalog,rows:[girl,other]},girl),[other]);
});
