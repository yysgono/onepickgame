const { test } = require('node:test');
const assert = require('node:assert/strict');
const { worldcupDescription } = require('../src/seo/worldcupMetadata');
const copy = require('../src/seo/siteHomeCopy.json');
const cup = {title:'Demo?', original_language:'ko', description:'원문', data:['A','B','C','D'].map(name=>({name}))};

test('Automatic entries are stable and localized across all supported languages', () => {
  assert.equal(Object.keys(copy).length, 20);
  for (const lang of Object.keys(copy)) {
    const variants = new Set();
    for (const id of ['1','2','3']) {
      const item = {...cup,id};
      const intro = worldcupDescription(item, lang);
      assert.equal(intro, worldcupDescription(JSON.parse(JSON.stringify(item)), lang));
      assert.doesNotMatch(intro, /\{(title|n|names)\}|\?\./);
      if (lang === 'ko') assert.equal(intro, '원문');
      else {
        assert.match(intro,/4/);
        assert.match(intro,/A, B, C/);
        variants.add(intro);
      }
      assert.equal(worldcupDescription({...item,original_language:lang,description:'Manual'},lang),'Manual');
    }
    if (lang !== 'ko') assert.equal(variants.size,3,lang);
  }
});

test('English prompts distinguish topics, preserve translations and keep credits', () => {
  for (const [category,title,pattern] of [['music','Songs',/4 songs/],['food','Dessert',/4 options/],['game','Characters',/4 characters/]]) {
    assert.match(worldcupDescription({...cup,category,title}),pattern);
  }
  assert.equal(worldcupDescription({...cup,description_translations:{en:'Custom'}}),'Custom');
  for (const view of ['entry','result']) {
    assert.match(worldcupDescription({...cup,id:'c4eafcd1-9b8c-4a7d-8f45-d18966343096'},'en',view),/Twemoji.*CC BY/);
  }
});
