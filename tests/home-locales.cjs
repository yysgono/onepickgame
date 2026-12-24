const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { LANGUAGES } = require('../src/seo/sitePaths');
const { directorySeo, directorySlug } = require('../src/seo/worldcupDirectory');
const { CATEGORY_KEYS, getCategorySeo } = require('../src/seo/categorySeo');
const { renderHomeBody } = require('../home-seo-support.cjs');
const site = require('../src/seo/siteHomeCopy.json');
const hubs = require('../src/seo/platformHomeCopy.json');
const shell = require('../src/seo/homeShellCopy.json');
const labels = require('../src/seo/worldcupDirectoryCopy.json');
const games = require('../src/seo/worldcupCardCopy.json');

function complete(value) {
  assert.equal(typeof value,'string');
  assert(value.trim().length > 0);
  assert.doesNotMatch(value,/undefined|null|\{\w+\}|\uFFFD/);
}

test('localized landing copy, five game intros, directory and category metadata', () => {
  for (const lang of LANGUAGES) {
    const game = directorySeo(lang);
    const list = directorySeo(lang,1);
    const next = directorySeo(lang,2);
    const newest = directorySeo(lang,2,'latest');
    const platform = hubs[lang];
    const titles = [site[lang],game,list,next,newest];
    assert.equal(new Set(titles.map(x=>x.title)).size,titles.length,lang);
    for (const meta of titles) {
      for (const key of ['heading','title','description']) complete(meta[key]);
      assert(meta.title.endsWith(lang==='ko'?'| 원픽게임':'| OnePickGame'));
    }
    assert.notEqual(game.description,list.description);
    assert.notEqual(list.description,next.description);
    assert(newest.title.includes(labels[lang].latest));
    assert(list.title.includes(labels[lang].popular));
    assert.equal(platform.titles.length,5);
    assert.equal(platform.descriptionLines.length,5);
    platform.titles.forEach(complete);
    for (const lines of platform.descriptionLines) {
      assert(lines.length >= 1);
      lines.forEach(complete);
    }
    if (lang !== 'ko') {
      complete(shell[lang].search);
      assert.deepEqual(shell[lang].modes,[0,2,1,4].map(i=>platform.titles[i]));
      assert.notEqual(game.description,game.modeIntro);
    }
    const categories = Object.keys(CATEGORY_KEYS).map(key => getCategorySeo(lang,key));
    for (const meta of categories) {
      complete(meta.title);
      complete(meta.description);
      assert(meta.title.includes(meta.label));
      if (lang==='ko' && meta.key==='food') {
        assert.equal(meta.label,'음식 이상형 월드컵');
        assert.match(meta.description,/메뉴.*음식.*대결/);
      } else assert(meta.description.includes(meta.label));
    }
    assert.equal(new Set(categories.map(x=>x.title)).size,categories.length);
  }
});

test('server output uses local navigation, play counts, page numbers and stable URL parameters', () => {
  const row = {id:'10000000-0000-4000-8000-000000000001',title:'Game',category:'game',plays:12345,leader:{name:'A',wins:23}};
  for (const lang of LANGUAGES) {
    const number = new Intl.NumberFormat(lang);
    const base = '/'+lang+'/';
    const main = new JSDOM(renderHomeBody([row],lang,directorySeo(lang),'',{preview:true,total:12345})).window.document;
    assert.equal(main.querySelector('.home-shell').dir,lang==='ar'?'rtl':'ltr');
    assert.equal(main.querySelector('.home-shell-summary').textContent,directorySeo(lang).modeIntro);
    assert(main.querySelector('.home-shell-create').textContent.includes(shell[lang].create));
    if(lang!=='ko') {
      const names=[...main.querySelectorAll('.home-shell-nav a')].map(a=>a.lastChild.textContent);
      assert.deepEqual(names,hubs[lang].titles);
    }
    const all = main.querySelector('.cup-directory-all');
    assert(all.textContent.includes(number.format(12345)));
    assert.equal(all.getAttribute('href'),base+directorySlug(1));
    const plays=games[lang].plays+' '+number.format(row.plays);
    assert(main.querySelector('.cup-chart-game .cup-directory-meta').textContent.includes(plays));
    assert(main.querySelector('.cup-directory-leader').textContent.includes(number.format(23)));
    if(lang!=='ko')assert(main.querySelector('.cup-directory-leader').textContent.includes(labels[lang].wins));
    complete(main.querySelector('.cup-directory').textContent);
    const next = new JSDOM(renderHomeBody([row],lang,directorySeo(lang,2,'latest'),'',{
      page:2,preview:false,total:12345,sort:'latest'
    })).window.document;
    assert(next.querySelector('.cup-directory-plays').textContent.includes(plays));
    assert.equal(next.querySelector('.cup-directory-sort [aria-current]').textContent,labels[lang].latest);
    assert.equal(next.querySelector('.cup-directory-pager [aria-current]').textContent,number.format(2));
    assert.equal(next.querySelector('.cup-directory-pager [rel=next]').getAttribute('href'),base+directorySlug(3,'latest'));
    complete(next.querySelector('.cup-directory').textContent);
  }
});

test('default HTML uses the Korean home description for search and sharing', () => {
  const html = require('node:fs').readFileSync(require.resolve('../public/index.html'), 'utf8');
  const doc = new JSDOM(html).window.document;
  for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
    const tags = doc.querySelectorAll(selector);
    assert.equal(tags.length, 1, selector);
    assert.equal(tags[0].content, site.ko.description, selector);
  }
});
