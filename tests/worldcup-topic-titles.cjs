const assert = require('node:assert/strict');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');
const {LANGUAGES} = require('../src/seo/sitePaths');
const {entryName, worldcupPageTitle: title} = require('../src/seo/worldcupMetadata');
const {getCategorySeo} = require('../src/seo/categorySeo');
const {directorySeo} = require('../src/seo/worldcupDirectory');
const {renderHomeBody} = require('../home-seo-support.cjs');
const copy = require('../src/seo/platformHomeCopy.json');
const labels = require('../src/seo/worldcupTopicLabels.json');
const home = require('../src/seo/siteHomeCopy.json');

test('localized search titles and shorter menu labels match their respective pages', () => {
  for (const [lang, label] of Object.entries({
    en:'Ideal Type World Cup', ja:'理想型ワールドカップ', zh:'理想型世界杯',
    id:'World Cup Tipe Ideal', th:'Ideal Type World Cup'
  })) {
    // Localized search phrases may differ from the short navigation label.
    const searchTerm = {id:'Piala Dunia Tipe Ideal', th:'เกมเลือก 1 ใน 2'}[lang] || label;
    assert(home[lang].title.startsWith(searchTerm));
    assert.equal(copy[lang].titles[0], label);
    assert.equal(directorySeo(lang).heading, lang === 'id' ? searchTerm : label);
    assert(directorySeo(lang).title.startsWith(searchTerm));
    if (lang === 'th') assert(directorySeo(lang).title.includes(label));
    assert(directorySeo(lang, 1).title.includes(label));
  }
  assert.equal(home.ko.title.endsWith('| 원픽게임'),true);
  assert.equal(directorySeo('ko').title,'이상형 월드컵 인기 순위와 주제별 모음 | 원픽게임');
});

test('categories and saved title evidence select a topic without rewriting the creator’s text', () => {
  const cases = [
    ['en','K-pop Idols','korea','Ideal Type World Cup'],
    ['en','Best Pizza','food','Food Bracket'],
    ['en','Best Vocalists','music','Music Bracket'],
    ['en','Best Albums','music','Music Bracket'],
    ['ja','アニメ主題歌','music','推し曲トーナメント'],
    ['ja','好きな歌手','music','音楽トーナメント'],
    ['zh','甜点','food','美食二选一'],
    ['es','Canciones de BTS','music','Torneo de canciones'],
    ['es','Idols de K-pop','korea','El mundial de tu bias'],
    ['es','Actores coreanos','korea','Torneo 1 contra 1'],
    ['th','ไอดอลเกาหลี','korea','เลือกไอดอลคนโปรด'],
    ['th','อาหารเกาหลี','food','เลือกอาหารจานโปรด'],
    ['de','Beste Songs','music','Song-Turnier'],
    ['tr','Sevdiğin Şarkılar','music','Şarkı Düellosu'],
    ['fr','Personnages de jeux','game','Tournoi de personnages'],
    ['ru','Персонажи аниме','anime-manga','Турнир персонажей'],
    ['id','Karakter anime','anime_manga','Duel Karakter'],
    ['en','Songs to Cook To','food','Food Bracket'],
    ['en','Untitled','constructor','Ideal Type World Cup']
  ];
  for (const [lang,name,key,topic] of cases) {
    assert.equal(title(name,lang,key),name+' | '+topic+' | OnePickGame');
  }
  assert.equal(title('BTS','ja','music','방탄소년단 노래 이상형 월드컵'),'BTS | 推し曲トーナメント | OnePickGame');
  assert.equal(title('BTS','ja','music','방탄소년단 멤버'),'BTS | 音楽トーナメント | OnePickGame');
  assert.equal(title('좋아하는 곡','ko','music'),'좋아하는 곡 | 이상형 월드컵 | 원픽게임');
  assert.equal(title('과일 이상형 월드컵','ko','food'),'과일 이상형 월드컵 | 원픽게임');
  assert.equal(entryName({title:'원본',title_translations:{de:'Titel'}},'fr'),'원본');
  assert.equal(entryName({title:'원본',title_translations:{de:'Titel'}},'de'),'Titel');
  assert.equal(entryName({},'ja'),'理想型ワールドカップ');
  assert(getCategorySeo('ja','music').title.includes('推し曲トーナメント'));
  assert(getCategorySeo('de','music',2).title.includes('Song-Turniere · 2 | OnePickGame'));
  assert(getCategorySeo('es','music').title.includes('Torneo de canciones'));
});

test('no duplicate format or site suffix across supported locales', () => {
  assert.deepEqual(Object.keys(labels).sort(),[...LANGUAGES].sort());
  for (const lang of LANGUAGES.filter(code=>code!=='ko')) {
    for (const key of ['music','anime_manga','food','game','movie_drama','etc']) {
      const value = title('Test',lang,key);
      assert(!value.includes('undefined'));
      assert.equal(title(value,lang,key),value);
    }
  }
  for(const [lang,name] of [
    ['en','Idol Ideal Type Worldcup'],['en','Best Films Bracket'],
    ['ja','好きな曲トーナメント'],['zh','角色二選一'],['es','Torneo de canciones'],
    ['id','Piala Dunia Tipe Ideal'],['th','K-pop Ideal Type World Cup']
  ]) assert.equal(title(name,lang,'music'),name+' | OnePickGame');
});

test('Traditional Chinese instructions use the existing Chinese hub without new links or pagination', () => {
  const rows = Array.from({length:7},(_,i)=>({
    id:'10000000-0000-4000-8000-00000000000'+i, title:'卡片 '+i, category:'game', plays:5
  }));
  for (const lang of ['zh','ko','en']) {
    const dom = new JSDOM(renderHomeBody(rows,lang,directorySeo(lang),'',{preview:true,total:7}));
    const d = dom.window.document;
    const guide = d.querySelector('.cup-directory details[lang="zh-Hant"]');
    assert.equal(Boolean(guide),lang==='zh');
    if(guide) assert.match(guide.textContent,/理想型世界盃.*二選一/);
    assert.equal(d.querySelectorAll('.cup-directory-card').length,5);
    assert.equal(d.querySelector('.cup-directory-all').getAttribute('href'),'/'+lang+'/ideal-type-world-cup?page=1');
    assert.equal(d.querySelectorAll('a[href*="zh-Hant"]').length,0);
    dom.window.close();
  }
});
