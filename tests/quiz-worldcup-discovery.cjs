const test = require('node:test');
const assert = require('node:assert/strict');
const {rankRecentWorldcups} = require('../src/utils/rankRecentWorldcups');
const translations = require('../src/components/sharing/copy.json');
const {LANGUAGES} = require('../src/seo/sitePaths');
const ids = items => items.map(item => item.id);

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

test('each locale has distinct start/result actions and confirmations', () => {
  for (const lang of LANGUAGES) {
    const t = translations[lang];
    assert.ok(t.copyStart && t.copyResult && t.startCopied && t.resultCopied, lang);
    assert.notEqual(t.copyStart, t.copyResult);
    assert.notEqual(t.startCopied, t.resultCopied);
  }
});
