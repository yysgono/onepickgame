const assert = require('node:assert/strict');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');
const {renderTemplateHtml} = require('../top-nine-template-routes.cjs');
const {renderBoardHtml} = require('../top-nine-board-routes.cjs');
const {renderWorldcupViewHtml} = require('../worldcup-view-routes.cjs');
const languages = require('../src/utils/siteLanguages.json').map(([code]) => code);
const origin = 'https://www.onepickgame.com';
const id = 'e99e72d4-6c41-4eed-984c-05ee7471d85d';
const shell = '<html><head></head><body><div id="root"></div></body></html>';
const cup = {id, title:'한국어 원본 제목', original_language:'ko', title_translations:{}, data:[]};
const board = {id, title:'한국어 원본 구절판', slots:[], titleSources:[]};
const documentOf = html => new JSDOM(html).window.document;

test('public results link to their source templates and keep the creator title', () => {
 const result = {...board, title_is_custom:true, source_worldcup_ids:[cup.id], titleSources:[cup]};
 const doc = documentOf(renderBoardHtml(shell,origin,'fr',result));
 assert.equal(doc.querySelector('h1').textContent,board.title);
 assert(doc.querySelector('a[href="/fr/mytop9/templates/'+cup.id+'"]'));
 const unlisted = documentOf(renderBoardHtml(shell,origin,'fr',{...result,unlisted:true}));
 assert(!unlisted.querySelector('a[href*="/templates/"]'));
 assert.match(unlisted.querySelector('meta[name=robots]').content,/noindex/);
});

test('localized names in worldcup metadata, original title fallback and distinct quiz category headings', () => {
 const {getListSeo} = require('../src/seo/listSeo.js');
 const meta = require('../src/seo/worldcupMetadata.js');
 const title = '알플레이 asmr 목소리 이상형 월드컵';
 assert.equal(meta.worldcupPageTitle(title,'ko'),title+' | 원픽게임');
 const translated = {...cup,title,description:'원본 소개',data:[{name:'후보',name_translations:{fr:'Mon choix'}}]};
 const desc = meta.worldcupDescription(translated,'fr');
 assert(desc.includes(title));
 assert(desc.includes('Mon choix'));
 assert(!desc.includes('원본 소개'));
 assert.notEqual(getListSeo('quiz','ko','?category=person').title,getListSeo('quiz','ko','?category=entertainment').title);
});

function checkLinks(document, path, current) {
  const links = [...document.querySelectorAll('link[rel=alternate][hreflang]')]
    .filter(link => link.hreflang !== 'x-default');
  assert.equal(links.length, 20);
  assert.deepEqual(new Set(links.map(link => link.hreflang)), new Set(languages));
  for (const link of links) {
    assert.equal(link.href, origin + '/' + link.hreflang + '/' + path);
  }
  assert.equal(document.querySelector('link[rel=canonical]').href, origin+'/'+current+'/'+path);
  assert.equal(document.querySelector('link[hreflang=x-default]').href, origin+'/ko/'+path);
  assert.equal(document.querySelector('.page-language-links'), null);
}

test('all template, board and result languages have matching head metadata without auxiliary menus', () => {
  for (const current of languages) {
    for (const kind of ['nine', 'tier']) {
      const path = (kind === 'nine' ? 'mytop9/templates/' : 'tier-list/create/') + id;
      const document = documentOf(renderTemplateHtml(shell, origin, current, cup, kind));
      checkLinks(document, path, current);
      assert(document.querySelector('h1').textContent.includes(cup.title));
      assert.equal(document.querySelector('link[rel=canonical]').href, origin+'/'+current+'/'+path);
      assert.equal(document.querySelector('meta[name=robots]').content, 'index,follow');
    }
    const document = documentOf(renderBoardHtml(shell, origin, current, board));
    checkLinks(document, 'mytop9/'+id, current);
    checkLinks(documentOf(renderWorldcupViewHtml(shell, origin, current, 'result', cup)), 'result/'+id, current);
    assert.equal(documentOf(renderBoardHtml(shell, origin, current, {...board, unlisted:true}))
      .querySelector('.page-language-links'), null);
    assert.equal(documentOf(renderWorldcupViewHtml(shell, origin, current, 'match', cup, '16'))
      .querySelector('.page-language-links'), null);
  }
});
