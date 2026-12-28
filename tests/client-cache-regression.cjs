const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

function read(file) {
  return readFileSync(join(__dirname, '..', 'src', file), 'utf8');
}

// Exercise the actual module-private cache functions with a clock and no network.
function section(file, begin, end) {
  const source = read(file);
  const start = source.indexOf(begin);
  const stop = source.indexOf(end, start);
  assert.ok(start >= 0 && stop > start, file);
  return source.slice(start, stop);
}

function quizCache() {
  let now = 0, revision = 0;
  const source = section('utils/supabaseQuizApi.js', 'const QUIZ_LIST_CACHE_TTL', 'export const QUIZ_LANGUAGES');
  const state = Function('Date', 'contentRevision', source + `
    return {get: getCachedQuizList, clear: clearQuizListCache, size: () => quizListCache.size};
  `)({now: () => now}, () => revision);
  return {...state, tick(ms) { now += ms; }, revise() { revision++; }};
}

test('starting a match keeps the round picker cache until the result is saved', () => {
  const match = read('components/Match.js');
  const initialRead = match.search(/fetchWinnerStatsFromDB\s*\(\s*cup\.id/);
  const commit = match.indexOf('await saveWorldcupResult(');
  const invalidate = match.search(/invalidateStatsCache\s*\(\s*cup\.id/);
  const redirect = match.indexOf('setShouldRedirect({cup, winner})');
  assert.ok(initialRead >= 0 && initialRead < commit);
  assert.ok(commit < invalidate && invalidate < redirect);
});

test('quiz lists share requests, expire at five seconds and retain at most forty entries', async () => {
  const q = quizCache();
  let calls = 0;
  const load = () => ++calls;
  assert.deepEqual(await Promise.all([q.get('a', load), q.get('a', load)]), [1, 1]);
  q.tick(4999);
  assert.equal(await q.get('a', load), 1);
  q.tick(1);
  await q.get('b', load);
  assert.equal(q.size(), 1);
  for (let i = 0; i < 50; i++) await q.get('page-' + i, load);
  assert.equal(q.size(), 40);
  assert.equal(await q.get('page-49', load), 52);
  assert.equal(await q.get('page-0', load), 53);
  q.tick(5000);
  await q.get('latest', load);
  assert.equal(q.size(), 1);
});

test('a cleared quiz response cannot refill the list or drop a newer pending request', async () => {
  const q = quizCache();
  const old = Promise.withResolvers(), fresh = Promise.withResolvers();
  const first = q.get('same', () => old.promise);
  q.clear();
  const second = q.get('same', () => fresh.promise);
  old.resolve('old');
  assert.equal(await first, 'old');
  assert.equal(q.size(), 0);
  const follower = q.get('same', () => assert.fail('duplicate request'));
  fresh.resolve('new');
  assert.deepEqual(await Promise.all([second, follower]), ['new', 'new']);
  assert.equal(await q.get('same', () => assert.fail('missing current cache')), 'new');

  const late = Promise.withResolvers();
  const older = q.get('slow', () => late.promise);
  q.clear();
  await q.get('slow', () => 'current');
  late.resolve('obsolete');
  await older;
  assert.equal(await q.get('slow', () => assert.fail('new value lost')), 'current');
});

test('a changed quiz revision and rejected loader do not populate the cache', async () => {
  const q = quizCache();
  const pending = q.get('old', () => 'old');
  q.revise();
  await pending;
  assert.equal(q.size(), 0);
  await assert.rejects(q.get('same', () => { throw Error('offline'); }), /offline/);
  assert.equal(await q.get('same', () => 'ok'), 'ok');
});

test('game search suggestions retry failures after ten seconds and reuse successes for five minutes', async () => {
  const source = section('components/GameSearchTerms.js', 'const rankings =', 'export function useTypedSearch');
  for (const failure of [
    () => ({ok: false}),
    () => { throw Error('network'); },
    () => ({ok: true, json: () => { throw Error('bad JSON'); }}),
    () => ({ok: true, json: () => ({})}),
  ]) {
    let now = 0, calls = 0;
    const fetch = async () => ++calls === 1 ? failure() : {ok: true, json: () => ({all: []})};
    const load = Function('Date', 'fetch', source + 'return loadRankings;')({now: () => now}, fetch);
    assert.deepEqual(await Promise.all([load('ko'), load('ko')]), [null, null]);
    now = 9999;
    assert.equal(await load('ko'), null);
    assert.equal(calls, 1);
    now = 10000;
    assert.deepEqual(await load('ko'), {all: []});
    now += 299999;
    await load('ko');
    assert.equal(calls, 2);
    now++;
    await load('ko');
    assert.equal(calls, 3);
    await load('en');
    assert.equal(calls, 4);
  }
});
