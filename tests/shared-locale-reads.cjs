const {test} = require('node:test');
const assert = require('node:assert/strict');
const {LANGUAGES} = require('../src/seo/sitePaths');
const blog = require('../src/seo/blogSeo');
const groups = require('../src/seo/blogTranslationGroups.json');
const {makeCache} = require('../content-discovery.cjs');

// Render an actual SEO route, with no network, credentials or built assets.
require('../seo-template.cjs').loadSeoTemplate = async () =>
  '<html lang="ko"><head></head><body><div id="root"></div></body></html>';
const installNine = require('../top-nine-routes.cjs');
const installTier = require('../tier-list-seo.cjs');
const origin = 'https://example.test';
const source = '11111111-1111-4111-8111-111111111111';
const work = '22222222-2222-4222-8222-222222222222';
const titles = Object.fromEntries(LANGUAGES.map(lang => [lang, 'Public ' + lang]));

function fixture(kind) {
  const state = {calls: {}, fail: ''};
  const tables = {
    tier_lists: [{id:work, title:'Original', source_worldcup_id:source}],
    top_nine_public_boards: [{id:work, title:'Original', source_worldcup_ids:[source]}],
    worldcups: [{id:source, title:'Original', tier_preset_title_translations:titles}],
    top_nine_templates: [{source_worldcup_id:source, title_translations:titles}],
  };
  const client = {from(table) {
    assert(Object.hasOwn(tables, table));
    return {
      select() {return this;}, order() {return this;}, limit() {return this;},
      is() {return this;}, eq() {return this;}, in() {return this;}, abortSignal() {return this;},
      then(done) {
        state.calls[table] = (state.calls[table] || 0) + 1;
        done(state.fail === table ? {error: Error('unavailable')} : {data: structuredClone(tables[table])});
      },
    };
  }};
  const directory = {list: async (type, lang, category, page) => ({
    lang, category, page, sort:'popular', templates:[{id: source, title: 'Template ' + lang}],
  })};
  let handler;
  const app = {use(fn) {handler = fn;}};
  if (kind === 'nine') installNine(app, origin, client, null, directory);
  else installTier(app, client, origin, null, directory);
  state.request = async (lang, extra = {}) => {
    const seo = kind === 'nine' ? 'top-nine' : 'tier-list-list';
    const res = {
      code:200, headers:{}, type() {return this;}, setHeader(k,v) {this.headers[k] = v;},
      status(code) {this.code = code; return this;}, send(body) {this.body = body;},
    };
    await handler({query:{seo, lang, ...extra}}, res, () => assert.fail('missed route'));
    assert.equal(res.code, 200);
    return res;
  };
  return state;
}

for (const kind of ['nine','tier']) {
  test(kind + ' shares public reads across 20 simultaneous locales, preserving titles and links', async () => {
    const page = fixture(kind);
    const path = kind === 'nine' ? 'mytop9' : 'tier-list';
    const pages = await Promise.all(LANGUAGES.map(lang => page.request(lang)));
    for (const [i, res] of pages.entries()) {
      const lang = LANGUAGES[i];
      assert(res.body.includes('href="' + origin + '/' + lang + '/' + path + '/' + work + '">Public ' + lang + '</a>'));
      assert(res.body.includes('"lang":"' + lang + '"'));
      assert.match(res.headers['Cache-Control'], /s-maxage=/);
    }
    assert.deepEqual(page.calls, kind === 'nine'
      ? {top_nine_public_boards:1, worldcups:1, top_nine_templates:1}
      : {tier_lists:1, worldcups:1});
  });
}

test('board reads are scoped to each client and category; a failed list can retry', async () => {
  const a = fixture('nine'), b = fixture('nine');
  await Promise.all([a.request('ko'), a.request('ja', {category:'games'}), b.request('ko')]);
  assert.equal(a.calls.top_nine_public_boards, 2);
  assert.equal(b.calls.top_nine_public_boards, 1);
  const retry = fixture('nine');
  retry.fail = 'top_nine_public_boards';
  const results = await Promise.all([retry.request('ko'), retry.request('en')]);
  assert(results.every(res => res.headers['Cache-Control'] === 'no-store'));
  retry.fail = '';
  assert((await retry.request('en')).body.includes('>Public en</a>'));
  assert.equal(retry.calls.top_nine_public_boards, 2);
});

test('tier source failures retry, fresh snapshots invalidate titles and private lists do not read them', async t => {
  let now = 0;
  t.mock.method(Date, 'now', () => now);
  const page = fixture('tier');
  page.fail = 'worldcups';
  await page.request('ko');
  page.fail = '';
  assert((await page.request('en')).body.includes('>Public en</a>'));
  now = 59999;
  await page.request('ar');
  assert.deepEqual(page.calls, {tier_lists:1, worldcups:2});
  now++;
  await page.request('ko');
  const privatePage = await page.request('ko', {mine:'1'});
  assert.equal(privatePage.headers['Cache-Control'], 'no-store');
  assert.deepEqual(page.calls, {tier_lists:2, worldcups:3});
});

test('blog shares only overlapping public translation queries, retaining per-post paths and fresh publication checks', async () => {
  const pending = makeCache(Date.now, 0, 0, () => false);
  const group = groups.find(row => Object.keys(row).length === LANGUAGES.length);
  const articles = Object.entries(group).map(([language,id]) => ({language, id, slug:'guide-' + language}));
  let calls = 0;
  const db = {from() {return {select() {return this;}, async in(field, ids) {
    calls++;
    assert.equal(field, 'id');
    assert.deepEqual(ids, Object.values(group));
    return {data:articles};
  }};}};
  const shared = post => blog.translations(db, post, false, pending);
  const paths = await Promise.all(articles.map(shared));
  assert.equal(calls, 1);
  const expected = Object.fromEntries(articles.map(row => [row.language, row.slug]));
  for (const path of paths) assert.deepEqual(path, expected);
  assert.notEqual(paths[0], paths[1]);
  const removed = articles.pop();
  assert.equal((await shared(articles[0]))[removed.language], undefined);
  assert.equal(calls, 2);
  await Promise.all(articles.slice(0,2).map(row => blog.translations(db, row, true)));
  assert.equal(calls, 4, 'unshared publisher reads remain independent');
});

test('blog base slugs, exact custom slugs and failed reads are isolated', async () => {
  const pending = makeCache(Date.now, 0, 0, () => false);
  let calls = 0, fail = true;
  const read = async () => {
    calls++;
    return fail ? {error:Error('failed')} : {data:[]};
  };
  const db = {from: () => ({select: () => ({in:read, eq:read})})};
  const load = (language,slug) => blog.translations(db, {language,slug,id:999999}, true, pending);
  await assert.rejects(load('ko','sample-ko'), /failed/);
  fail = false;
  const results = await Promise.all([load('ko','sample-ko'),load('en','sample-en'),
    load('ko','another-ko'),load('ko','topic,1-ko'),load('en','topic,1-en')]);
  assert.equal(calls, 5);
  assert.deepEqual(results, [{ko:'sample-ko'},{en:'sample-en'},{ko:'another-ko'},
    {ko:'topic,1-ko'},{en:'topic,1-en'}]);
});
