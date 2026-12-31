const test = require('node:test');
const assert = require('node:assert/strict');
const home = require('../src/seo/platformHomeData');

function page(lang, label) {
  const data = home.empty(lang);
  for (const group of data.groups) {
    Object.assign(group, {rows: [{label, href: group.href}], unavailable: false, hasMore: true, nextOffset: 1});
  }
  return data;
}

test('partial home requests only missing kinds and never trusts sibling placeholders', async () => {
  const partial = page('ko', 'server');
  partial.groups[1] = home.empty('ko').groups[1];
  partial.groups[3] = home.empty('ko').groups[3];
  partial.popularSearches = ['example'];
  const calls = [];
  const result = await home.load({
    lang: 'ko', initial: partial,
    readPublic: async (lang, {kind}) => {
      calls.push(kind);
      if (kind === partial.groups[3].kind) throw Error('offline');
      return page(lang, 'repaired');
    },
  });
  assert.deepEqual(calls, [partial.groups[1].kind, partial.groups[3].kind]);
  assert.equal(result.groups[1].rows[0].label, 'repaired');
  assert.equal(result.groups[3].unavailable, true);
  assert.equal(result.groups[2].rows[0].label, 'server');
  assert.deepEqual(result.popularSearches, ['example']);
  const retry = await home.load({
    lang: 'ko', initial: result, refresh: true,
    fetch: async (url, options) => {
      calls.push([new URL(url, 'https://example.test').searchParams.get('kind'), options.cache]);
      return Response.json(page('ko','retried'));
    },
    readPublic: async () => { calls.push('unexpected'); }
  });
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2], [partial.groups[3].kind, 'no-store']);
  assert.equal(retry.groups[3].rows[0].label, 'retried');
  assert.equal(retry.groups[1].rows[0].label, 'repaired');
  assert.equal(retry.groups[2].rows[0].label, 'server');
});

test('an isolated random ranking failure does not query any of the other games', async () => {
  const fixture = require('./platform-home-fixtures.cjs');
  const loader = require('../src/seo/platformHome');
  const client = fixture.client();
  const partial = page('ko','server');
  partial.groups.find(g => g.kind === 'random').unavailable = true;
  const result = await home.load({lang:'ko', initial:partial, readPublic:loader.makeLoader(client)});
  assert.deepEqual(client.calls.map(c=>c.table),['random_pick_play_counts']);
  assert(result.groups.every(g=>!g.unavailable));
});

test('reading the embedded home never renews its lifetime or resurrects it after a refresh', () => {
  let clock = 0;
  const first = page('ko', 'original');
  const pages = home.firstPages({...first, groups: [...first.groups].reverse()}, () => clock);
  clock = 179999;
  assert.deepEqual(pages.read('ko'), {data: first, fresh: true});
  clock++;
  assert.deepEqual(pages.read('ko'), {data: first, fresh: false});
  const next = page('ko', 'new');
  pages.save('ko', next);
  clock += 179999;
  assert.deepEqual(pages.read('ko'), {data: next, fresh: true});
  clock++;
  assert.deepEqual(pages.read('ko'), {data: next, fresh: false});
  clock = 0;
  assert.equal(pages.read('ko').fresh, false);
});

test('a client-only home stores at most three locale snapshots and rejects invalid responses', () => {
  const pages = home.firstPages({lang: 'ko', groups: []});
  pages.save('ko', page('en', 'wrong locale'));
  pages.save('ko', {...page('ko', 'bad version'), version: -1});
  assert.deepEqual(pages.read('ko'), {data: null, fresh: false});
  for (const lang of ['ko', 'en', 'ja', 'ar']) pages.save(lang, page(lang, lang));
  assert.deepEqual(pages.read('ko'), {data: null, fresh: false});
  for (const lang of ['en', 'ja', 'ar']) assert.equal(pages.read(lang).data.groups[0].rows[0].label, lang);
});

test('a failed refresh keeps usable cards and a retry, without renewing the expired page', async () => {
  let clock = 0;
  const first = page('ko', 'old');
  const pages = home.firstPages(first, () => clock);
  clock = 180000;
  const calls = [];
  const failed = await home.load({
    lang: 'ko', refresh: true,
    fetch: async (url, options) => { calls.push([url, options.cache]); return {ok: false}; },
    readPublic: async (lang, options) => { calls.push([lang, options.refresh]); throw Error('offline'); },
  });
  assert.deepEqual(calls, [['/api/platform-home?lang=ko', 'no-store'], ['ko', true]]);
  pages.save('ko', failed);
  assert.deepEqual(pages.read('ko'), {data: first, fresh: false});
  const shown = home.retainUnavailable(failed, first);
  assert(shown.groups.every(g => g.unavailable && !g.hasMore && g.rows[0].label === 'old'));
  assert(first.groups.every(g => !g.unavailable && g.hasMore));
  assert.deepEqual(home.retainUnavailable(failed, page('en', 'other')), failed);
});

test('a failed ranking with default cards cannot trigger further pagination during an outage', () => {
  const partial = page('ko', 'default');
  const random = data => data.groups.find(group => group.kind === 'random');
  random(partial).unavailable = true;
  for (const previous of [null, page('ko', 'ranked')]) {
    const shown = home.retainUnavailable(partial, previous);
    assert.equal(random(shown).rows[0].label, previous ? 'ranked' : 'default');
    assert.equal(random(shown).hasMore, false);
    assert.equal(random(shown).unavailable, true);
  }
  assert(random(partial).hasMore);
});

test('only missing sections fall back, preserving a successful empty result and new cards', () => {
  const first = page('ko', 'old');
  const partial = page('ko', 'new');
  partial.groups[0] = home.empty('ko').groups[0];
  partial.groups[1] = {...home.empty('ko').groups[1], unavailable: false};
  const shown = home.retainUnavailable(partial, first);
  assert.equal(shown.groups[0].rows[0].label, 'old');
  assert.deepEqual(shown.groups[1].rows, []);
  assert.equal(shown.groups[2].rows[0].label, 'new');
  const pages = home.firstPages(null);
  pages.save('ko', shown);
  assert.equal(pages.read('ko').fresh, false);
  const recovered = page('ko', 'recovered');
  pages.save('ko', recovered);
  assert.deepEqual(pages.read('ko'), {data: recovered, fresh: true});
  assert.equal(home.retainUnavailable(recovered, shown), recovered);
});
