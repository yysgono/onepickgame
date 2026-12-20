const test = require('node:test');
const assert = require('node:assert/strict');
const {createSearch} = require('../home-search.cjs');
const {makeCache} = require('../content-discovery.cjs');

function fixture() {
  const state = {clock:0, names:0, previews:0, failure:''};
  const now = () => state.clock;
  const rows = Array.from({length:7}, (_,i) => ({
    id:String(i), title:'여자 ' + i, title_translations:{ko:'여자 ' + i, en:'Women ' + i}
  }));
  const handler = createSearch(async kind => ({
    rows:kind === 'worldcup' ? rows : [], next:null
  }), makeCache(now), async () => {
    state.previews++;
    const media = () => ({images:['img']});
    media.complete = state.failure !== 'media';
    return media;
  }, async () => {
    if (state.failure === 'counts') throw Error('counts');
    return new Map([['6',20]]);
  }, async term => {
    state.names++;
    if (state.failure === 'names') throw Error('names');
    return new Set(term === 'faker' ? ['0'] : []);
  }, makeCache, now);
  state.search = (q, args={}) => handler({query:{lang:'ko',q,...args}}, {
    setHeader(key,value) { if (key === 'Cache-Control') assert.equal(value,'no-store'); },
    json(value) { return value; }
  });
  return state;
}

test('coalesce duplicate searches, keep locale and pagination distinct, expire at 20s', async () => {
  const s = fixture();
  const results = await Promise.all(Array.from({length:10}, () => s.search('여자')));
  const first = results[0].groups.find(g => g.kind === 'worldcup');
  assert.equal(first.total,7);
  assert.equal(first.rows.length,5);
  assert.match(first.rows[0].href,/ko\/select-round\/6$/);
  assert.deepEqual(await s.search(' 여자 '),results[0]);
  assert.equal(s.previews,1);
  const en = await s.search('여자',{lang:'en'});
  assert.match(en.groups[0].rows[0].href,/^\/en\//);
  const next = await s.search('여자',{kind:'worldcup',offset:'5'});
  assert.equal(next.groups[0].rows.length,2);
  assert.equal(s.previews,3);
  assert.equal(s.names,1);
  s.clock = 20000;
  await s.search('여자');
  assert.equal(s.names,2);
  assert.equal(s.previews,4);
  assert.equal((await s.search('Faker')).groups[0].total,1);
  await s.search('롤');
  assert.equal(s.names,3);
});

test('retry failed candidate, ranking and thumbnail reads', async () => {
  for (const failure of ['names','counts','media']) {
    const s = fixture();
    s.failure = failure;
    const first = await s.search('여자');
    assert.equal(first.partial, failure === 'names');
    s.failure = '';
    const next = await s.search('여자');
    assert.equal(next.partial,false);
    assert.equal(s.previews,2);
    assert.equal(s.names,failure === 'names' ? 2 : 1);
    assert.match(next.groups[0].rows[0].href,/select-round\/6$/);
  }
});
