const test = require('node:test');
const assert = require('node:assert/strict');
const install = require('../quiz-seo.cjs');
const { LANGS } = require('../src/seo/quizSeo.cjs');
const topics = require('../src/seo/quizTopics.json');
const origin = 'https://www.onepickgame.com';
const first = '81a4e4cd-54a7-40b5-a14a-bf52bca8a41e';
const second = '5e62b108-df46-4456-b0f3-4403e41e424a';

function fixture(overrides = {}, mount = install) {
  const counts = { quiz: 0, sample: 0, audio: 0 };
  const state = { published: true, audio: true, projections: [], ...overrides };
  let handle;
  const db = { from(table) {
    let kind, id;
    return {
      select(fields) {
        kind = table === 'quizzes' ? 'quiz' : fields === 'sort_order' ? 'audio' : 'sample';
        if (kind === 'sample') state.projections.push(fields);
        assert.doesNotMatch(fields, /audio_url|correct_answer|answer_image/);
        return this;
      },
      eq(k, v) { if (k === 'quiz_id' || k === 'id') id = v; return this; },
      is() { return this; }, not() { return this; }, neq() { return this; },
      order() { return this; }, maybeSingle() { return this; },
      limit(n) { assert.equal(n, kind === 'audio' ? 1 : 20); return this; },
      then(resolve) {
        counts[kind]++;
        setImmediate(() => {
          if (kind === 'quiz') return resolve({ data: state.published ? {
            id, title: 'Quiz', original_language: 'ko', content_languages: LANGS,
            question_count: 42, description: state.description, description_translations:state.translations,
            thumbnail_url: state.cover
          } : null });
          if (kind === 'audio') return resolve({data: state.audio ? [{sort_order: 35}] : []});
          resolve({data: state.empty ? [] : [{image_url: '/' + id + '.jpg', question_text: 'Test'}]});
        });
      }
    };
  }};
  mount({get() {}, use(fn) { handle = fn; }}, db, origin, {
    loadTemplate: async () => '<html><head></head><body><div id="root"></div></body></html>'
  });
  async function render(lang, id = first, headers = {}) {
    const path = '/' + lang + '/quiz/' + id;
    const res = { code: 200, set() { return this; }, type() { return this; },
      status(n) { this.code = n; return this; }, send(html) { this.html = html; } };
    await handle({path, originalUrl: path, query: {}, method: 'GET', headers}, res, assert.fail);
    return res;
  }
  return {render, state, counts};
}

test('simultaneous localized previews share only pending reads and keep localized markup', async () => {
  const {render, counts, state} = fixture();
  assert.equal(LANGS.length, 20);
  const pages = await Promise.all(LANGS.map(lang => render(lang)));
  assert.deepEqual(counts, {quiz: 1, sample: 1, audio: 1});
  for (const [i, {code, html}] of pages.entries()) {
    assert.equal(code, 200);
    const lang = LANGS[i];
    assert.ok(html.includes('lang="' + lang + '"'));
    assert.ok(html.includes(origin + '/' + lang + '/quiz/' + first));
    assert.ok(html.includes(origin + '/' + first + '.jpg'));
    assert.ok(html.includes(topics[lang].types.sound.intro.slice(0, 10)), lang);
  }
  state.audio = false;
  assert.ok(!(await render('ko')).html.includes(topics.ko.types.sound.intro));
  assert.deepEqual(counts, {quiz: 2, sample: 2, audio: 2});
  state.published = false;
  assert.equal((await render('ko')).code, 404);
  assert.equal(counts.sample, 2);
});

test('no extra reads for complete metadata, no audio query for empty samples', async () => {
  const {render, counts, state} = fixture({description: 'Saved', cover: '/cover.jpg'});
  await render('ko');
  assert.deepEqual(counts, {quiz: 1, sample: 0, audio: 0});
  state.description = 'Original, saved';
  state.empty = true;
  const page = await render('en');
  assert.ok(page.html.includes(state.description));
  assert.deepEqual(counts, {quiz: 2, sample: 1, audio: 0});
});

test('distinct quizzes and authorized requests do not share previews', async () => {
  const {render, counts} = fixture();
  const pages = await Promise.all([render('ko'), render('en', second), render('ko', first, {authorization:'test'})]);
  assert.ok(pages[0].html.includes(first + '.jpg'));
  assert.ok(pages[1].html.includes(second + '.jpg'));
  assert.deepEqual(counts, {quiz: 3, sample: 3, audio: 3});
});

test('empty and saved descriptions use independent projections on the same quiz', async () => {
  const {render, counts, state} = fixture({translations: {ko:'직접 작성한, 설명'}});
  const [en,ko] = await Promise.all([render('en'), render('ko')]);
  assert.equal(counts.quiz, 1);
  assert.equal(counts.sample, 2);
  assert.equal(state.projections.filter(s => s.includes('question_text,question_translations')).length, 1);
  assert.equal(state.projections.filter(s => !/question_text|question_translations/.test(s)).length, 1);
  assert.ok(ko.html.includes(state.translations.ko));
  assert.ok(!en.html.includes(state.translations.ko));
});
