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

test('reading the embedded home never renews its lifetime or resurrects it after a refresh', () => {
  let clock = 0;
  const first = page('ko', 'original');
  const pages = home.firstPages({...first, groups: [...first.groups].reverse()}, () => clock);
  clock = 59999;
  assert.deepEqual(pages.read('ko'), {data: first, fresh: true});
  clock++;
  assert.deepEqual(pages.read('ko'), {data: first, fresh: false});
  const next = page('ko', 'new');
  pages.save('ko', next);
  clock += 59999;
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
  clock = 60000;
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
