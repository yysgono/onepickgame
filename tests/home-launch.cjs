const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const home = require('../src/seo/platformHome');
const {launchCards, compact} = require('../src/seo/homeLaunch');
const {id,other} = require('./platform-home-fixtures.cjs');

function featured(lang) {
  const data = home.empty(lang);
  const path = '/' + lang + '/';
  const images = [1,2,3].map(i=>'https://example.com/img'+i+'.webp');
  const byKind = kind => data.groups.find(g=>g.kind === kind).rows;
  byKind('worldcup').push({href:path+'select-round/'+id, label:'A & B', candidateCount:16, images});
  byKind('nine').push({href:path+'mytop9/'+other, label:'Top 9',
    slots:images.map(src=>({src})), template:{label:'Make <9>', href:path+'mytop9/templates/'+id}});
  byKind('quiz').push({href:path+'quiz/'+other,label:'Quiz',image:images[0],questionCount:5});
  return data;
}

test('home offers the same localized destinations on first render and after app startup',()=>{
  assert.equal(home.LANGUAGES.length,20);
  for (const [lang] of home.LANGUAGES) {
    const data = featured(lang);
    const cards = launchCards(data,lang);
    assert.deepEqual(cards.map(c=>c.kind),['worldcup','nine','quiz']);
    assert.deepEqual(cards.map(c=>c.images.length),[2,3,1]);
    assert.equal(compact[lang].length,5);
    assert.ok(cards.every(c=>c.action && c.title));
    assert.equal(cards[0].href,'/'+lang+'/match/'+id+'/16#quick');
    assert.equal(cards[1].href,'/'+lang+'/mytop9/templates/'+id);
    const html = JSDOM.fragment(home.render(data,lang));
    const links = [...html.querySelectorAll('.launch-card')];
    assert.deepEqual(links.map(a=>a.getAttribute('href')),cards.map(c=>c.href));
    assert.equal(links[1].querySelector('strong').textContent,'Make <9>');
    assert.ok(links[0].relList.contains('nofollow'));
  }
});

test('ineligible or malformed items never supply launch actions, later valid items still work',()=>{
  const d = featured('ko');
  const [cups,boards,,quizzes] = d.groups.map(g=>g.rows);
  const cup = cups[0], quiz=quizzes[0];
  cups.unshift(null, {...cup,images:['https://example.com/movie.mp4']}, {...cup,candidateCount:15});
  quizzes.unshift({...quiz, label:'성인 배우'}, {...quiz, href:'/en/quiz/'+id});
  assert.equal(launchCards(d,'ko')[2].label,'Quiz');
  cups.pop();
  quizzes.pop();
  boards[0].slots = {};
  assert.deepEqual(launchCards(d,'ko'),[]);
  d.ninePicks = [{...boards[0].template,image:quiz.image}];
  assert.deepEqual(launchCards(d,'ko').map(c=>c.kind),['nine']);
  assert.deepEqual(launchCards({groups:null},'ko'),[]);
  assert.deepEqual(launchCards(d,'xx'),[]);
});
