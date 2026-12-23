const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { captureRoutePreview, previewFor, discardOtherPreviews } = require('../src/utils/initialRoutePreview');
const { LANGUAGES, siteHome } = require('../src/seo/sitePaths');
const home = require('../src/seo/platformHome');
const copy = require('../src/seo/siteHomeCopy.json');
const origin = 'https://www.onepickgame.com';
const id = '9c3bb902-f9f6-4d8a-8e1a-34bf92c7babb';
function capture(pathname, search = '', robots = 'index, follow', canonical = origin + pathname + search) {
  const location = {pathname, search};
  const a = {origin, pathname:'/ko/select-round/'+id, textContent:'F1'};
  const items = Array.from({length:24}, (_, i) => ({textContent:'Candidate '+i, querySelector:()=>null}));
  const main = {
    querySelector: s => s === 'h1' ? {textContent:'F1'} : null,
    querySelectorAll: s => s === 'section > ul > li' ? items :
      [a, {...a, origin:'https://example.com'}, {...a, pathname:'/ko/admin'}, {...a, pathname:'/en/select-round/'+id}]
  };
  const head = {
    'link[rel="canonical"]': {href:canonical},
    'meta[name="robots"]': {content:robots},
    'meta[name="description"]': {content:'F1 drivers'}
  };
  captureRoutePreview({ownerDocument:{title:'F1 | OnePickGame', querySelector:s=>head[s]}, querySelector:s=>s==='main'?main:null}, location);
  return previewFor(location);
}

test('home metadata and language links preserve every locale including root and /en', () => {
  const shell = readFileSync(require.resolve('../public/index.html'), 'utf8');
  assert(copy.ko.title.includes('퀴즈 맞히기') && copy.ko.title.length <= 40);
  const dom = new (require('jsdom').JSDOM)(shell);
  const head = dom.window.document.head;
  for (const key of ['title','description']) {
    for (const selector of [key==='title'?'title':'meta[name="description"]',
        'meta[property="og:'+key+'"]','meta[name="twitter:'+key+'"]']) {
      const tags=head.querySelectorAll(selector);
      assert.equal(tags.length,1,selector);
      assert.equal(selector==='title'?tags[0].textContent:tags[0].content,copy.ko[key],selector);
    }
  }
  dom.window.close();
  assert.equal(siteHome('ko'), '/');
  assert.equal(siteHome('en'), '/en');
  assert.equal(LANGUAGES.length, 20);
  for (const lang of LANGUAGES) {
    const html = home.render(home.empty(lang), lang);
    assert.equal((html.match(/<h1\b/g)||[]).length, 1);
    assert.equal((html.match(/class="platform-section /g)||[]).length, 5);
    const links = html.split('<details class="platform-locales">')[1];
    for (const other of LANGUAGES) {
      assert(links.includes('href="' + siteHome(other) + '"' + (lang===other?' aria-current="page"':'')));
    }
    assert.equal((links.match(/aria-current=/g)||[]).length, 1);
  }
});

test('public game previews are bounded, localized and discarded on navigation', () => {
  for (const lang of LANGUAGES) for (const route of ['select-round', 'result']) {
    const pathname = '/' + lang + '/' + route + '/' + id;
    const preview = capture(pathname);
    assert.equal(preview.candidates.length, 12);
    assert.equal(preview.seo.lang, lang);
    assert.equal(preview.seo.slug, route + '/' + id);
    assert.equal(preview.seo.description, 'F1 drivers');
    assert.equal(previewFor({pathname,search:'?q=new'}), undefined);
    discardOtherPreviews({pathname:'/',search:''});
    assert.equal(previewFor({pathname,search:''}), undefined);
  }
});

test('exclude private, noncanonical, filtered and unsupported pages', () => {
  const path = '/ko/select-round/' + id;
  for (const page of ['/ko/admin','/ko/match/'+id+'/8','/ko/edit-worldcup/'+id,'/xx/result/'+id,'/en/select-round/new']) {
    assert.equal(capture(page), undefined);
  }
  assert.equal(capture(path, '', 'noindex, follow'), undefined);
  assert.equal(capture(path, '', 'index', origin+'/'), undefined);
  assert.equal(capture(path, '?mine=1'), undefined);
  assert.equal(capture('/ko/category/game', '?search=game'), undefined);
  const cat = capture('/ko/category/game', '?page=2');
  assert.equal(cat.seo.slug, 'category/game?page=2');
  assert.deepEqual(cat.links, [{href:path, text:'F1'}]);
});

test('result headings stay distinct from entry titles in all supported languages', () => {
  const metadata = require('../src/seo/worldcupMetadata');
  const labels = require('../src/seo/worldcupViewSeoCopy.json');
  const cup = { title:'F1!', original_language:'pt', title_translations:{ko:'F1 팀 월드컵', ja:'F1チーム'} };
  for (const lang of LANGUAGES) {
    const name = cup.title_translations[lang] || cup.title;
    assert.equal(metadata.resultHeading(cup, lang), name + ' · ' + labels[lang].result);
    assert.notEqual(metadata.resultHeading(cup, lang), metadata.entryName(cup, lang));
  }
  assert(!metadata.worldcupDescription(cup, 'pt').includes('!.'));
  assert.equal(metadata.worldcupDescription({...cup,description:'Keep this!.'}, 'pt'), 'Keep this!.');
});
