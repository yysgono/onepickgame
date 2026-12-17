const test = require('node:test');
const assert = require('node:assert/strict');
const {mixQuizCards, quizColumns, openingCount} = require('../src/utils/quizDiscovery');
const {rankRecentWorldcups} = require('../src/utils/rankRecentWorldcups');
const translations = require('../src/components/sharing/copy.json');
const recommended = require('../src/components/quizRecommendedLabels.json');
const {LANGUAGES} = require('../src/seo/sitePaths');
const rows = (n, start = 1) => Array.from({length:n}, (_, i) => ({id:start+i,category:i%3}));
const ids = items => items.map(item => item.id);

test('new and featured quizzes can surface without losing displaced popular items', () => {
  const featured = [{id:1}, {id:81}, {id:82}];
  const latest = [{id:1}, {id:82}, {id:100}, {id:99}, {id:98}];
  const opening = mixQuizCards(rows(10), featured, latest).slice(0,10);
  assert.equal(opening.length, 10);
  assert.ok(opening.some(item => item.id === 81));
  assert.ok(opening.some(item => item.id >= 98));
  for (const size of [20,30,100]) {
    const next = mixQuizCards(rows(size), featured, latest);
    assert.deepEqual(next.slice(0,10), opening);
    assert.equal(new Set(ids(next)).size, next.length);
    assert.ok(rows(size).every(item => next.some(card => card.id === item.id)));
  }
  assert.equal(mixQuizCards(rows(100), featured, latest).length, 100);
});

test('small or missing extra pools never make duplicate cards or blank slots', () => {
  assert.deepEqual(ids(mixQuizCards([], [], [])), []);
  assert.deepEqual(ids(mixQuizCards(rows(2), rows(2), rows(2))), [1,2]);
  assert.equal(mixQuizCards(rows(10)).length, 10);
  assert.deepEqual(ids(mixQuizCards([], rows(1), rows(1,2))), [1,2]);
});

test('recent worldcups use topic, local title and recency, excluding current and duplicates', () => {
  const current = {id:'x',category:'idol',currentTitle:'여자 아이돌 이상형 월드컵',lang:'ko'};
  const items = [
    {id:'x'}, {id:'a', title:'음식 이상형 월드컵'},
    {id:'b', category:'idol', title:'남자 배우'},
    {id:'c', category:'idol', title:'가수'},
    {id:'d', category:'idol', title_translations:{ko:'여자 아이돌 무대 이상형 월드컵'}},
    {id:'d'}, {id:'e'},
  ];
  assert.deepEqual(ids(rankRecentWorldcups(items, current)), ['d','b','c','a']);
  assert.deepEqual(rankRecentWorldcups([], current), []);
});

test('each locale has distinct start/result actions, confirmations, and a quiz sort label', () => {
  for (const lang of LANGUAGES) {
    const t = translations[lang];
    assert.ok(recommended[lang] && t.copyStart && t.copyResult && t.startCopied && t.resultCopied, lang);
    assert.notEqual(t.copyStart, t.copyResult);
    assert.notEqual(t.startCopied, t.resultCopied);
  }
});

test('phone, laptop, desktop and ultrawide openings use complete rows', () => {
  for (const [width, columns, count] of [
    [375,2,10], [768,3,12], [1024,4,12], [1348,5,15], [1920,6,18],
    [2048,7,21], [2560,8,24], [3000,9,27], [3840,10,30], [4480,10,30],
  ]) {
    assert.equal(quizColumns(width), columns);
    assert.equal(openingCount(columns), count);
    assert.equal(count % columns, 0);
    const first = mixQuizCards(rows(count), rows(7, 12), rows(6, 29)).slice(0, count);
    const next = mixQuizCards(rows(count + 10), rows(7, 12), rows(6, 29)).slice(0, count + 10);
    assert.deepEqual(first, next.slice(0, count));
    assert.equal(new Set(ids(next)).size, count + 10);
  }
});

test('both quiz activity headings are present in each site language', () => {
  const labels = require('../src/components/quizActivityLabels.json');
  for (const lang of LANGUAGES) assert.ok(labels[lang].fresh && labels[lang].played, lang);
});
