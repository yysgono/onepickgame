const assert = require('node:assert/strict');
const home = require('../src/seo/platformHome');
const languages = require('../src/utils/siteLanguages.json');
assert.equal(languages.length,20);
for(const [lang] of languages) {
  const page=home.empty(lang);
  const sample=(href)=>({href,label:'An example',description:'A sample',date:'2026-12-01',questionCount:1,plays:1});
  page.recentGames=[sample('/'+lang+'/select-round/recent')];
  for(const group of page.groups){
    group.rows=[{...sample(group.href+'/game'),template:sample(group.href+'/template')}];
  }
  const html=home.render(page,lang);
  const anchors=[...html.matchAll(/<a [^>]*>/g)].map(m=>m[0]);
  const cards=anchors.filter(a=>/\/(game|recent|template)"/.test(a));
  assert.equal(cards.length,9);
  assert.ok(cards.every(a=>a.includes('rel="nosublink"')&&!a.includes('nofollow')));
  assert.equal(anchors.filter(a=>a.includes('nosublink')).length,cards.length);
  assert.equal(page.groups.length,5);
  for(const {href} of page.groups){
    const hubs=anchors.filter(a=>a.includes('href="'+href+'"'));
    assert.equal(hubs.length,3);
    assert.ok(hubs.every(a=>!a.includes('nosublink')));
  }
  assert.equal(/<h1[^>]*>.*?alt="원픽게임"/.test(html),lang==='ko');
}
console.log('20 locales passed');
