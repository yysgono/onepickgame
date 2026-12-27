const test = require('node:test');
const assert = require('node:assert/strict');
const { readPublicCup } = require('../public-worldcup-read.cjs');
const { publicReads } = require('../public-page-guard.cjs');
const { makeCache } = require('../content-discovery.cjs');
const { loadPublicStats, renderPublicStats } = require('../worldcup-public-stats.cjs');
const { entryRanking } = require('../src/utils/worldcupRanking.js');

test('only compatible, concurrent public reads share a query', async () => {
  const reads = [];
  let result = { data: {id:'abc'} };
  const client = { from(table) {
    assert.equal(table, 'worldcups');
    return {
      select(fields) { reads.push(fields); return this; },
      eq(column,id) { assert.deepEqual([column,id], ['id','abc']); return this; },
      is(column,value) { assert.deepEqual([column,value], ['deleted_at',null]); return this; },
      maybeSingle() { if (result instanceof Error) throw result; return result; }
    };
  }};
  await Promise.all([readPublicCup(client,'ABC'), readPublicCup(client,'abc'),
    readPublicCup(client,'abc'), readPublicCup({...client},'abc')]);
  assert.equal(reads.length,2);
  assert.match(reads[0],/description_translations/);
  assert.doesNotMatch(reads[1],/tier_preset_title_translations/);
  await Promise.all([readPublicCup(client,'abc'), readPublicCup(client,'abc')]);
  assert.equal(reads.length,3);
  result = Error('offline');
  await assert.rejects(readPublicCup(client,'abc'), /offline/);
  result = {data:null};
  assert.equal((await readPublicCup(client,'abc')).data,null);
  assert.equal(reads.length,5);
});

test('public stats expire at 45 seconds and never cache errors or empty rows', async () => {
  let clock = 0, calls = 0;
  const cup = { id:'a' };
  const {stats} = publicReads(makeCache, async () => {
    calls++;
    if (calls === 1) return {status:'unavailable'};
    if (calls === 2) return {status:'ready',rows:[]};
    return {status:'ready',rows:[{win_count:calls}]};
  }, () => clock);
  const read = () => stats(null,cup);
  await read(); await read();
  await Promise.all([read(),read()]);
  clock = 44999;
  assert.equal((await read()).rows[0].win_count,3);
  clock++;
  assert.equal((await read()).rows[0].win_count,4);
  cup.id = 'b';
  assert.equal((await read()).rows[0].win_count,5);
});

test('projected RPC keeps identical entry and result rankings in every locale', async () => {
  const cup = {id:'cup',data:[{id:'a',name_translations:{ko:'가'}},{id:'b'}]};
  const rows = ['a','b'].map((candidate_id,i) => ({
    candidate_id, name:candidate_id, image:'img', user_win_count:1, user_total_games:1,
    user_match_count:3, user_match_wins:2, win_count:2, match_wins:3+i, match_count:5, total_games:4
  }));
  const client = {rpc: () => ({select: fields => ({abortSignal: () => ({
    data: rows.map(row => Object.fromEntries(fields.split(',').map(key => [key,row[key]])))
  })})})};
  const snapshot = await loadPublicStats(client,cup);
  assert.equal(snapshot.status,'ready');
  assert.equal(Object.keys(snapshot.rows[0]).length,6);
  for (const lang of Object.keys(require('../src/seo/worldcupPublicStatsCopy.json'))) {
    assert.deepEqual(entryRanking(cup,snapshot.rows,lang),entryRanking(cup,rows,lang));
    assert.equal(renderPublicStats(cup,lang,snapshot),renderPublicStats(cup,lang,{...snapshot,rows}));
  }
});

test('20 locales share only the in-flight public row, with isolated SEO fields', async () => {
  const { concurrentDetailRead } = require('../public-page-guard.cjs');
  const read = concurrentDetailRead();
  const langs = require('../src/utils/siteLanguages.json');
  assert.equal(langs.length,20);
  let count = 0;
  const load = async () => ({ data: { version: ++count } });
  const get = { method: 'GET' };
  const rows = await Promise.all(langs.map(([lang]) => read({...get,lang},'ABC',load)));
  assert.equal(count,1);
  rows[0].data.seo_questions = [];
  assert.equal(rows[1].data.seo_questions,undefined);
  assert.equal((await read(get,'abc',load)).data.version,2);
  const requests = [get,{method:'HEAD'}, {method:'POST'}, {...get, headers:{authorization:'test'}}];
  await Promise.all([...requests.map(r => read(r,'abc',load)),read(get,'def',load),concurrentDetailRead()(get,'abc',load)]);
  assert.equal(count,7);
  await assert.rejects(read(get,'abc',()=>{throw Error('offline');}),/offline/);
  assert.equal((await read(get,'abc',()=>({data:null}))).data,null);
  assert.equal((await read(get,'abc',load)).data.version,8);
});
