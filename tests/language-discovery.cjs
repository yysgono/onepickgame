const assert = require('node:assert/strict');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');
const {pageLanguageLinks, renderLanguageLinks} = require('../src/seo/languageLinks.js');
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

function checkLinks(document, path, current) {
  const links = [...document.querySelectorAll('.page-language-links a')];
  assert.equal(links.length, 20);
  assert.deepEqual(links.map(link => link.hreflang), languages);
  for (const link of links) {
    assert.equal(link.href, origin + '/' + link.hreflang + '/' + path);
    assert.equal(link.lang, link.hreflang);
  }
  assert.equal(document.querySelector('.page-language-links a[aria-current=page]').hreflang, current);
}

test('every supported language gets reciprocal, real links to the same content', () => {
  for (const current of languages) {
    for (const path of ['select-round/'+id, 'tier-list/'+id, 'mytop9/'+id, 'mytop9/templates/'+id]) {
      const canonical = origin + '/' + current + '/' + path;
      checkLinks(documentOf(renderLanguageLinks(canonical, languages, current)), path, current);
      assert.equal(pageLanguageLinks(canonical+'?edit=private#draft', languages)[0].href.includes('?'), false);
    }
    const home = pageLanguageLinks(origin + '/' + current);
    assert.equal(home.find(link => link.language === 'en').href, origin+'/');
    assert.equal(home.find(link => link.language === 'ja').href, origin+'/ja');
  }
  assert.equal(pageLanguageLinks(origin + '/').length, 20);
  assert.deepEqual(pageLanguageLinks('javascript:alert(1)'), []);
  assert.deepEqual(pageLanguageLinks(origin + '/admin'), []);
  assert.equal(pageLanguageLinks(origin+'/ko/quiz/'+id, ['ko','fr','xx','ko']).length, 2);
  assert.equal(renderLanguageLinks(origin+'/ko/quiz/'+id, ['ko'], 'ko'), '');
});

test('untranslated templates, public boards and worldcup results expose all languages in their first HTML', () => {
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
