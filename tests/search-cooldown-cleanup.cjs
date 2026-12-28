const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {transformSync} = require('@babel/core');
const {LANGUAGES} = require('../src/seo/sitePaths');

const now = Date.UTC(2026, 11, 27);
const cooldown = 30 * 60 * 1000;
const expired = String(now - cooldown);
const games = [undefined, 'worldcup', 'quiz', 'tier', 'nine', 'random'];
const key = (word, lang = 'ko', game) =>
  'onepick_search_' + (game ? game + '_' : '') + lang + '_' + encodeURIComponent(word);

const code = transformSync(readFileSync(join(__dirname, '../src/utils/recordSearch.js'), 'utf8'), {
  configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
}).code;

function fixture(idle = false) {
  const values = new Map(), reads = [], calls = [], callbacks = [];
  const state = {values, reads, calls, callbacks, clock: now, scans: 0};
  const storage = {
    get length() { state.scans++; return values.size; },
    key(i) { return [...values.keys()][i]; },
    getItem(k) { reads.push(k); return values.get(k) ?? null; },
    setItem(k, v) { values.set(k, v); },
    removeItem(k) { values.delete(k); },
  };
  const browser = idle ? {requestIdleCallback(cb) { callbacks.push(cb); }} : undefined;
  const supabase = {rpc(method, params) {
    calls.push([method, params]);
    return state.rpc ? state.rpc() : {error: null};
  }};
  const exports = {};
  const imports = {
    './supabaseClient': {supabase},
    '../seo/homeSearchTerms': require('../src/seo/homeSearchTerms'),
    '../seo/sitePaths': require('../src/seo/sitePaths'),
  };
  Function('require', 'exports', 'localStorage', 'window', 'Date', code)(
    name => imports[name], exports, storage, browser, {now: () => state.clock});
  return Object.assign(state, {storage, record: exports.recordSearch});
}

test('first duplicate search removes expired home and game stamps across all 20 locales only', async () => {
  const s = fixture(true);
  assert.equal(LANGUAGES.length, 20);
  for (const lang of LANGUAGES) {
    for (const game of games) s.values.set(key('past', lang, game), expired);
  }
  const protectedEntries = [
    ['sb-auth-token', expired], ['draft', expired], ['language', expired], ['onepick_search_settings', expired],
    ['onepick_search_ko_recent_list', expired], ['onepick_search_ko_%XX', expired],
    ['onepick_search_ko_%2F', expired], ['onepick_search_ko_', expired],
    [key('past', 'zz'), expired], [key('past', 'ko', 'unknown'), expired],
    [key('UPPER'), expired], [key('a  b'), expired], [key('나 는'), expired],
  ];
  for (const [k,v] of protectedEntries) s.values.set(k,v);
  const keep = new Map([...protectedEntries, [key('나는솔로'), String(now - cooldown + 1)],
    [key('future'), String(now + 60000)], [key('setting'), '{"enabled":true}'],
    [key('seconds'), '1700000000'], [key('invalid'), '1e9'], [key('empty'), '']]);
  for (const [k,v] of keep) s.values.set(k,v);
  await s.record('   나는   솔로  ', 'ko');
  await s.record('setting', 'ko');
  await s.record('past', 'zz');
  await s.record('past', 'ko', 'unknown');
  assert.deepEqual(s.values, keep);
  assert.equal(s.calls.length, 0);
  for (const [k] of protectedEntries) assert(!s.reads.includes(k), k);
  assert.equal(s.callbacks.length, 1);
  s.callbacks[0]();
  assert.equal(s.scans, 1, 'late idle callback skips an already completed sweep');
});

test('idle pass, first search and throttled later sweeps run without recurring timers', async () => {
  const s = fixture(true);
  s.values.set(key('old'), expired);
  assert.equal(s.scans, 0);
  s.callbacks.shift()();
  assert.equal(s.values.size, 0);
  assert.equal(s.callbacks.length, 0);
  s.values.set(key('older'), expired);
  await s.record('Alpha', 'en', 'quiz');
  assert(!s.values.has(key('older')));
  s.values.set(key('later'), expired);
  s.clock += 299999;
  await s.record('alpha', 'en', 'quiz');
  assert(s.values.has(key('later')));
  s.clock++;
  await s.record('alpha', 'en', 'quiz');
  assert(!s.values.has(key('later')));
  assert.equal(s.calls.length, 1);
  assert.equal(s.scans, 3);
});

test('home and five game scopes retain their RPCs, locale keys, spaces and 30-minute boundary', async () => {
  const s = fixture();
  for (const lang of LANGUAGES) {
    for (const game of games) {
      await s.record('  Ice   Cream  ', lang, game);
      assert.equal(s.values.get(key('ice cream', lang, game)), String(now));
      const scoped = game || ['it','pl','nl','cs'].includes(lang);
      const params = {p_query: 'ice cream', p_language: lang};
      assert.deepEqual(s.calls.at(-1), scoped
        ? ['record_game_search', {...params, p_game: game || 'home'}]
        : ['record_search', params]);
    }
  }
  assert.equal(s.calls.length, 120);
  await s.record('icecream', 'en');
  assert.equal(s.calls.length, 121);
  s.clock += cooldown - 1;
  await s.record('ice cream', 'en');
  assert.equal(s.calls.length, 121);
  s.clock++;
  await s.record('ice cream', 'en');
  assert.equal(s.calls.length, 122);
  const refreshed = String(s.clock);
  assert.equal(s.values.get(key('ice cream', 'en')), refreshed);
  // The last full sweep was 1 ms before expiry. The next sweep clears the other terms.
  s.clock += 300000;
  await s.record('ice cream', 'en');
  assert.equal(s.calls.length, 122);
  assert.deepEqual([...s.values], [[key('ice cream', 'en'), refreshed]]);
});

test('concurrent Korean spellings share a pending request; both kinds of RPC failure can retry', async () => {
  const s = fixture();
  const pending = Promise.withResolvers();
  s.rpc = () => pending.promise;
  const first = s.record('나는 솔로', 'ko', 'worldcup');
  await s.record('나는솔로', 'ko', 'worldcup');
  assert.equal(s.calls.length, 1);
  pending.resolve({error: {message: 'offline'}});
  await first;
  assert.equal(s.values.size, 0);
  s.rpc = async () => { throw Error('network'); };
  await s.record('나는솔로', 'ko', 'worldcup');
  assert.equal(s.values.size, 0);
  s.rpc = null;
  await s.record('나는솔로', 'ko', 'worldcup');
  await s.record('나는 솔로', 'ko', 'worldcup');
  assert.equal(s.calls.length, 3);
  assert.deepEqual([...s.values], [[key('나는솔로', 'ko', 'worldcup'), String(now)]]);
});

test('skip a stamp refreshed during cleanup and tolerate blocked scans, reads, removals and writes', async () => {
  const fail = () => { throw Error('storage blocked'); };
  const concurrent = fixture();
  const k = key('other');
  concurrent.values.set(k, expired);
  const get = concurrent.storage.getItem;
  concurrent.storage.getItem = name => {
    const before = get(name);
    if (name === k) concurrent.values.set(k, String(now));
    return before;
  };
  await concurrent.record('other', 'ko');
  assert.equal(concurrent.values.get(k), String(now));
  assert.equal(concurrent.calls.length, 0);

  for (const method of ['key','getItem','removeItem']) {
    const s = fixture();
    s.values.set(key('past'), expired);
    s.values.set(key('fresh'), String(now));
    s.storage[method] = fail;
    await s.record('fresh', 'ko');
    assert.equal(s.calls.length, 0);
    assert.equal(s.values.get(key('fresh')), String(now));
  }
  const s = fixture();
  s.storage.setItem = fail;
  await s.record('fresh', 'ko');
  await s.record('fresh', 'ko');
  assert.equal(s.calls.length, 1);
  s.clock += cooldown;
  await s.record('fresh', 'ko');
  assert.equal(s.calls.length, 2);
});
