const {test} = require('node:test');
const assert = require('node:assert/strict');
const {gameTitleRank} = require('../src/utils/gameTitleRank');
const {LANGUAGES} = require('../src/seo/sitePaths');

// [query, title with a separate word, title with an embedded hit]
const samples = {
  ko:['롤','롤 퀴즈','브롤스타즈'], en:['cat','Cat quiz','Scatter'],
  ja:['猫','【猫】クイズ','子猫図鑑'], zh:['猫','《猫》测验','熊猫图鉴'],
  es:['sol','El sol','girasol'], fr:['été','Quiz été','société'],
  vi:['mèo','Đố mèo','mèocon'], de:['Ball','Der Ball','Fußball'],
  ru:['кот','Кот — тест','котик'], id:['air','Kuis air','cair'],
  pt:['mar','O mar','amar'], hi:['खेल','खेल प्रश्न','खेलना'],
  tr:['oyun','Bir oyun','oyuncu'], th:['เกม','เกม: ทายภาพ','วิดีโอเกม'],
  ar:['بحر','لغز بحر','البحر'], bn:['খেলা','খেলা কুইজ','খেলাধুলা'],
  it:['sole','Il sole','girasole'], pl:['gra','Gra – quiz','wygrana'],
  nl:['bal','De bal','voetbal'], cs:['hra','Hra: kvíz','výhra'],
};

test('rank words, embedded text, and secondary-only hits in every supported locale', () => {
  assert.deepEqual(Object.keys(samples).sort(), [...LANGUAGES].sort());
  for (const [lang, [term, whole, partial]] of Object.entries(samples)) {
    assert.deepEqual([whole,partial,'12345'].map(s => gameTitleRank(s,term)), [2,1,0],lang);
  }
});
test('keep original boundaries and check later occurrences, marks and literal punctuation', () => {
  for (const [title,term,rank] of [
    ['브롤 / 롤','롤',2], ['브롤롤','롤',1], ['롤러','롤',1],
    ['가위바위보','가위 바위 보',1], ['Go ＲＰＧ！','rpg',2],
    ['cafe\u0301','CAFÉ',2], ['เก่ง','เก',1], ['किताब','क',1],
    ['(C++)','c++',2], ['(a.b)','a.b',2], ['axb','a.b',0],
  ]) assert.equal(gameTitleRank(title,term),rank,title);
});
module.exports = {samples};
