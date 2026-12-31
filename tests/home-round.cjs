const assert = require('node:assert/strict');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');
const home = require('../src/seo/platformHome');
const fixture = require('./platform-home-fixtures.cjs');
const {quickRound, supportsQuickRound, resetRoundSession} = require('../src/utils/homeRound');

test('home cards link to round selection with just one localized quick start action',async()=>{
  for(const [language] of home.LANGUAGES){
    const data = await home.load(fixture.client(),language);
    const row = data.groups.find(g=>g.kind==='worldcup').rows[0];
    for(const candidateCount of [null,1,9,15,undefined])assert.equal(quickRound({...row,candidateCount},language),null);
    row.candidateCount=16;
    const doc = new JSDOM(home.render(data,language)).window.document;
    const link = doc.querySelector('.platform-card-start');
    assert.equal(link.getAttribute('href'),'/'+language+'/match/'+fixture.id+'/16#quick');
    assert.equal(link.textContent,quickRound(row,language).start);
    assert.doesNotMatch(link.textContent,/\{|undefined/);
    if(language==='ko')assert.equal(link.textContent,'16강 바로 시작');
    const card = link.closest('.platform-card--worldcup');
    assert.equal(card.querySelector('.platform-card-link').getAttribute('href'),row.href);
    assert.equal(card.querySelectorAll('a, button').length,2);
    assert.equal(doc.querySelector('.platform-round-choice'),null);
    assert.match(row.href,/select-round/);
    assert.equal(quickRound({...row,href:'https://example.com'},language),null);
  }
});
test('an edited or duplicate pool falls back, and restricted storage never blocks a start',()=>{
  const pool = Array.from({length:15},(_,id)=>({id}));
  assert.equal(supportsQuickRound([...pool,null,{},{id:'1'}]),false);
  assert.equal(supportsQuickRound([...pool,{id:15}]),true);
  assert.equal(supportsQuickRound(undefined),false);
  assert.doesNotThrow(()=>resetRoundSession('example',16));
});
