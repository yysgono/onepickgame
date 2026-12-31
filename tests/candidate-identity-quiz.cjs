const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const babel = require('@babel/core');
const identity = require('../src/utils/candidateIdentity');
const source = fs.readFileSync('src/components/QuizDetailPage.js', 'utf8');
const {code} = babel.transformSync(source + '\nexport { buildSession, displayedOptions };', {
  configFile: false, babelrc: false, presets: ['@babel/preset-react'],
  plugins: ['@babel/plugin-transform-modules-commonjs'],
});
const page = {};
new Function('require', 'exports', code)(key =>
  key === '../utils/candidateIdentity' ? identity : () => null, page);

const quizId = '47a73852-cc47-4b84-8539-088aea47df2d';
const primary = 'YUNJIN (LE SSERAFIM) - 허윤진';
const alias = 'HUH YUNJIN (LE SSERAFIM) - 허윤진';
const question = (name, ...others) => ({
  question_type: 'multiple_choice', source_candidate_id: true, auto_choices: true,
  correct_index: 0, options: [name, ...others], options_translations: {ko: ['ko-' + name]},
});

test('each quiz keeps its own primary question in the outline, regardless of order', () => {
  for (const [id, keep, remove, label] of [
    [quizId, 'adc54475-e546-46af-91c5-1f3215643879', '701bf9b9-2a2f-4f4c-b49f-a74bfd1145fd', primary],
    ['6ee91fb3-64e4-4b87-8e15-3415cda453de', '7c687bb2-7684-4122-b022-d2ddfa4fa2bd', '9a610ce5-1a69-46bc-bc48-b30182a99b75', alias],
  ]) {
    const rows = [remove, 'unrelated', keep].map(id => ({id, outline: true}));
    assert.deepEqual(identity.uniqueQuizQuestions(id, rows), rows.slice(1));
    assert.deepEqual(identity.uniqueQuizQuestions('member-quiz', rows), rows);
    assert.equal(identity.quizChoiceKey(id, primary), label);
    assert.equal(identity.quizChoiceKey(id, alias), label);
  }
});

test('a duplicate person cannot return via the RPC pool or saved answer choices', () => {
  const saved = question(primary, alias, 'A', 'B');
  const other = question('A', alias, 'B', 'C');
  const pool = [primary, alias, 'A', 'B', 'C'].map(name => question(name));
  for (const q of [saved, other]) {
    for (const order of [pool, pool.slice().reverse()]) {
      const [round] = page.buildSession([q], 'Choice', order, quizId);
      assert.deepEqual(round.options.slice().sort(), [primary, 'A', 'B', 'C'].sort());
      assert.equal(round.options[round.correct_index], q.options[0]);
      assert.equal(page.displayedOptions(round, 'ko')[round.correct_index], 'ko-' + q.options[0]);
    }
  }
  const [fallback] = page.buildSession([other], 'Choice', [], quizId);
  assert.deepEqual(fallback.options.slice().sort(), other.options.slice().sort());
  const short = primary.split(' - ')[0];
  const oldPool = [alias, short].map(name => question(name));
  const [legacy] = page.buildSession([other], 'Choice', oldPool, quizId);
  assert.deepEqual(legacy.options.slice().sort(), [short, 'A', 'B', 'C'].sort());
  assert.deepEqual(saved.options, [primary, alias, 'A', 'B']);
});

test('member quizzes, manual options and OX are preserved', () => {
  const saved = question(primary, alias, 'A', 'B');
  const [member] = page.buildSession([saved], 'Choice', [], 'member-quiz');
  assert.deepEqual(member.options.slice().sort(), saved.options.slice().sort());
  const ox = { ...question('O', 'X'), auto_choices: false, correct_index: 1 };
  const manual = { ...saved, auto_choices: false };
  assert.deepEqual(page.buildSession([manual, ox], 'Choice', [], quizId), [manual, ox]);
});

test('full question rows use their source, preserving unrelated names and lone alternates', () => {
  const cupId = '9117e591-dbf2-4145-84ec-9d81c3dd842b';
  const quiz = '6ee91fb3-64e4-4b87-8e15-3415cda453de';
  const candidates = Object.freeze([
    {id: '6da51655-3e5b-47a8-aad7-d266b2858556', name: 'HYEIN - 혜인'},
    {id: 'unrelated', name: 'HYEIN - 혜인'},
    {id: 'c49431a6-99be-4c86-9872-56f4abe15a5e', name: 'HYEIN (NewJeans) - 혜인'},
  ]);
  const rows = candidates.map(({id}, i) => ({
    id: 'new-question-' + i, source_candidate_id: id, source_worldcup_id: cupId,
  }));
  assert.deepEqual(identity.uniqueCandidates(cupId, candidates), candidates.slice(1));
  assert.equal(identity.uniqueCandidates('other-worldcup', candidates), candidates);
  assert.deepEqual(identity.uniqueQuizQuestions(quiz, rows), rows.slice(1));
  const subset = rows.slice(0, 2);
  assert.deepEqual(identity.uniqueQuizQuestions(quiz, subset), subset);
  const mixed = [...subset, {...rows[2], source_worldcup_id: 'other-worldcup'}];
  assert.deepEqual(identity.uniqueQuizQuestions(quiz, mixed), mixed);
  assert.equal(identity.quizChoiceKey(quizId, candidates[0].name), candidates[0].name);
});
