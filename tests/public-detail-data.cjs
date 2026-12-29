'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tierPage, boardSources, templateData } = require('../public-detail-data.cjs');
const { getTierListDetailSeo } = require('../src/seo/tierDetailSeo.js');
const { renderTemplateHtml } = require('../top-nine-template-routes.cjs');
const { renderBoardHtml } = require('../top-nine-board-routes.cjs');
const languages = Object.keys(require('../src/components/topNine/copy.json'));
const origin = 'https://www.onepickgame.com';
const shell = '<html lang="en"><head></head><body><div id="root"></div></body></html>';
const id = '00000000-0000-4000-a000-000000000001';
const cup = { id, title: '주제', original_language: 'ko', title_translations: { en: 'Topic' } };
const settings = { title_translations: { en: 'My nine', ko: '내 구절판' }, enabled: true };
const intro = { candidate_sources: ['source'] };
const items = Array.from({ length: 18 }, (_, i) => ({
  id: String(i), name: 'A & B <' + i + '>', image: 'https://example.org/' + i + '.png',
}));

function database(resolve) {
  const calls = [];
  return {
    calls,
    from(table) {
      const q = { table, filters: [] };
      calls.push(q);
      return {
        select(fields) { q.fields = fields; return this; },
        eq(...args) { q.filters.push(args); return this; },
        in(...args) { q.filters.push(args); return this; },
        is(...args) { q.filters.push(args); return this; },
        maybeSingle() { return resolve(q); },
        then(ok, fail) { return Promise.resolve().then(() => resolve(q)).then(ok, fail); },
      };
    },
  };
}

test('one compact tier lookup preserves every localized ranking and title', async () => {
  const full = { ...cup, user_id: 'actor', source_worldcup_id: id, candidates: items,
    tiers: { ONE_PICK: '6', S: ['1','3'], A: ['4'] }, thumbnail_url: items[0].image,
    _sourcePreset: cup, _authorNickname: 'Writer', description: items.map(x => x.name).join(', ') };
  const compact = { ...full, candidates: items.map(({ id, name }) => ({ id, name })) };
  const db = database(() => assert.fail('unexpected extra lookup'));
  const calls = [];
  const service = { rpc: async (...args) => { calls.push(args); return { data: compact }; } };
  const row = await tierPage(db, service, id.toUpperCase());
  assert.equal(row.joined, true);
  assert.deepEqual(calls, [['tier_public_seo_v1', { p_id: id.toUpperCase() }]]);
  assert.equal(db.calls.length, 0);
  assert.equal(languages.length, 20);
  for (const lang of languages) {
    assert.deepEqual(getTierListDetailSeo(row.data, lang, row.data._authorNickname),
      getTierListDetailSeo(full, lang, 'Writer'));
  }
});

test('tier misses stay missing, unavailable or malformed RPCs fall back with soft-delete filter', async () => {
  const db = database(() => ({ data: cup }));
  assert.equal((await tierPage(db, { rpc: async () => ({ data: null }) }, id)).data, null);
  assert.equal(db.calls.length, 0);
  for (const service of [null, { rpc: () => { throw Error('offline'); } },
    { rpc: async () => ({ error: {} }) }, { rpc: async () => ({ data: { id } }) }]) {
    const result = await tierPage(db, service, id);
    assert.equal(result.data, cup);
    assert.ok(!result.joined);
    assert.deepEqual(db.calls.at(-1).filters, [['deleted_at', null], ['id', id]]);
  }
});

test('board source titles use one public query, no candidate pool, unchanged 20-language HTML', async () => {
  const board = { id, source_worldcup_ids: [id], title: '내 구절판 - Writer', slots: items.slice(0, 9) };
  const db = database(() => ({ data: [{ ...cup, settings: { title_translations: settings.title_translations } }] }));
  const joined = await boardSources(db, board);
  assert.equal(db.calls.length, 1);
  assert.doesNotMatch(db.calls[0].fields, /data|slots|candidates/);
  assert.deepEqual(db.calls[0].filters, [['id', [id]], ['deleted_at', null]]);
  const legacy = database(({ fields, table }) => fields.includes('settings:') ? { error: {} }
    : { data: table === 'worldcups' ? [cup] : [{ ...settings, source_worldcup_id: id }] });
  const split = await boardSources(legacy, board);
  assert.deepEqual(joined, split);
  for (const lang of languages) {
    const render = titleSources => renderBoardHtml(shell, origin, lang, { ...board, titleSources });
    assert.equal(render(joined), render(split));
  }
});

for (const tier of [false, true]) {
  test((tier ? 'tier' : 'nine') + ' template keeps full candidates and intro with one lookup', async () => {
    const row = { ...cup, data: items, category: 'game', ...(tier ? { is_tier_preset: true } : {}) };
    const db = database(() => ({ data: { ...row, intro: [intro], ...(!tier && { settings }) } }));
    const result = await templateData(db, id, tier, false);
    assert.equal(db.calls.length, 1);
    assert.deepEqual(db.calls[0].filters, [['id',id], ['deleted_at',null]]);
    assert.doesNotMatch(db.calls[0].fields, /!inner/);
    const split = database(({ table, fields }) => fields.includes('intro:') ? { error: {} }
      : { data: table === 'worldcups' ? row : table === 'top_nine_templates' ? settings : intro });
    const fallback = await templateData(split, id, tier, false);
    assert.deepEqual(result, fallback);
    assert.deepEqual(result[0].data, row);
    for (const lang of languages) {
      const render = ([c, s, i]) => renderTemplateHtml(shell, origin, lang, { ...c.data,
        top_nine_recommended: s.data?.enabled === true, top_nine_title_translations: s.data?.title_translations || {},
        intro_sources: i.data.candidate_sources }, tier ? 'tier' : 'nine');
      assert.equal(render(result), render(fallback));
    }
  });
}

test('missing settings are optional, missing templates are not resurrected, editor stays minimal', async () => {
  const db = database(() => ({ data: { ...cup, settings: null, intro: [] } }));
  assert.deepEqual(await templateData(db, id, false, false), [{ data: cup }, { data: null }, { data: null }]);
  const empty = database(() => ({ data: null }));
  assert.equal((await templateData(empty, id, false, false))[0].data, null);
  assert.equal(empty.calls.length, 1);
  await templateData(empty, id, true, true);
  assert.equal(empty.calls.length, 2);
  assert.doesNotMatch(empty.calls[1].fields, /data|intro|settings/);
});
