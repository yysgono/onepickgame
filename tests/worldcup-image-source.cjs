const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const {JSDOM} = require('jsdom');
const dom = new JSDOM('<div id="root"></div>', {url:'https://example.org'});
Object.assign(global, {window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT:true});
const React = require('react');
const {createRoot} = require('react-dom/client');
const {act} = React;
const copy = require('../src/components/worldcup/imageSourceCopy.json');

function load(file, deps = {}) {
  const mod = {exports: {}};
  const {code} = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    presets: [['@babel/preset-env', {targets: {node:'current'}}], '@babel/preset-react'],
    babelrc: false, configFile: false,
  });
  new Function('require','module','exports', code)(id => {
    if (Object.hasOwn(deps, id)) return deps[id];
    return require(id);
  }, mod, mod.exports);
  return mod.exports;
}
const sources = load('src/utils/candidateSources.js');
const {candidateSources, draftSources, normalizeImageSource, clearReplacedSource} = sources;
const {importableCandidates, mergeImportedCandidates} = load('src/utils/worldcupCandidateImport.js', {
  './candidateSources': sources,
});
const {default: ImageSource, ImageSourceFields, MatchImageSources, imageSourceError} = load('src/components/worldcup/ImageSource.js', {
  '../../utils/candidateSources': sources, './imageSourceCopy.json': copy, './imageSource.css': {},
});
const credit = {imageSourceUrl: 'https://example.org/entry/14?a=b&c=5#photo', imageSourceAuthor: 'A <B>'};
const row = {id: 'original', name: 'First', image: 'https://example.org/media.webp', ...credit};
const youtube = 'https://www.youtube.com/watch?v=Abc123_defg';

test('optional image provenance survives edits, older drafts and candidate import without replacing IDs', () => {
  assert.deepEqual(candidateSources({}), {});
  assert.deepEqual(candidateSources({...row, imageSourceUrl: ''}), {});
  assert.deepEqual(candidateSources({...row, imageSourceAuthor: ' '}), {imageSourceUrl: credit.imageSourceUrl});
  assert.deepEqual(candidateSources(draftSources(row)), credit);
  assert.deepEqual(candidateSources(draftSources({image: row.image}, row)), credit);
  assert.deepEqual(candidateSources(draftSources({image: row.image, imageSourceUrl: ''}, row)), {});
  assert.deepEqual(candidateSources(draftSources({image: 'changed'}, row)), {});
  assert.deepEqual(candidateSources(clearReplacedSource(row, {...row, image: 'changed'})), {});
  assert.deepEqual(candidateSources(clearReplacedSource(row, {...row, name: 'new'})), credit);
  const imported = mergeImportedCandidates([], importableCandidates([row]), () => 'new').rows[0];
  assert.equal(imported.id, 'new');
  assert.deepEqual(candidateSources(imported), credit);
  assert.equal(imported.image_reused, true);
});

test('unsafe or malformed addresses cannot produce a link, YouTube never duplicates the source', () => {
  for (const value of ['javascript:alert(1)', '//example.org', 'https://user:pass@example.org',
    'https://localhost', 'https://127.0.0.1/', 'https://example.org:1234', 'https://example.org/\nfoo',
    'https://example.org/' + 'a'.repeat(2049), 'data:text/html,test']) {
    assert.equal(normalizeImageSource(value), null);
    assert.deepEqual(candidateSources({imageSourceUrl: value}), {});
  }
  assert.deepEqual(candidateSources({...row, videoSourceUrl: youtube}), {videoSourceUrl: youtube});
  assert.deepEqual(candidateSources({...row, imageSourceUrl:'https://youtu.be/Abc123_defg'}), {videoSourceUrl: youtube});
  for (const url of [youtube,'https://youtu.be/Abc123_defg','https://youtube.com/shorts/Abc123_defg']) {
    assert.deepEqual(candidateSources({...row, image: url}), {});
  }
});

test('match sources follow physical sides and exclude unavailable or video sources', async () => {
  const root = createRoot(document.getElementById('root'));
  const second = {...row, id: 'second', name: 'Second', imageSourceUrl: 'https://example.org/second'};
  const render = (lang, first, second) => act(async () => root.render(
    React.createElement(MatchImageSources, {first, second, lang})));
  const buttons = () => [...document.querySelectorAll('.cup-match-sources button')];
  const texts = () => buttons().map(item => item.textContent);
  for (const [lang, labels] of Object.entries(copy)) {
    const [left, right] = labels.slice(8);
    assert.ok(left && right && left !== right, lang);
    const expected = lang === 'ar' ? [right, left] : [left, right];
    await render(lang, row, second);
    assert.deepEqual(texts(), expected);
    for (const [i, item] of [row, second].entries()) {
      const button = buttons()[i];
      assert.ok(button.getAttribute('aria-label').includes(item.name));
      await act(async () => button.click());
      assert.equal(document.querySelector('dialog a').href, item.imageSourceUrl);
      await act(async () => document.querySelector('dialog button').click());
    }
    await render(lang, row, {...second, imageSourceUrl: 'javascript:bad'});
    assert.deepEqual(texts(), [expected[0]]);
    await render(lang, {...row, videoSourceUrl: youtube}, second);
    assert.deepEqual(texts(), [expected[1]]);
    await render(lang, {...row, image: youtube}, {});
    assert.equal(document.querySelector('.cup-match-sources'), null);
  }
  await act(async () => root.unmount());
});

test('editor, dialog and no-vote behavior in all 20 locales', async () => {
  const root = createRoot(document.getElementById('root'));
  let votes = 0;
  const render = (candidate, lang) => act(async () => root.render(
    React.createElement('div', {onClick: () => votes++},
      React.createElement(ImageSourceFields, {row:candidate, lang}),
      React.createElement(ImageSource, {row:candidate, lang}))));
  const find = selector => document.querySelector(selector);
  assert.equal(Object.keys(copy).length, 20);
  for (const [lang, labels] of Object.entries(copy)) {
    await render(row, lang);
    assert.equal(find('input[data-image-source]').value, row.imageSourceUrl);
    assert.equal(find('.cup-source-fields label:nth-of-type(2) input').value, row.imageSourceAuthor);
    assert.equal(find('.cup-source-button').textContent, labels[0]);
    await act(async () => find('.cup-source-button').click());
    assert.equal(find('dialog bdi').textContent, row.imageSourceAuthor);
    assert.equal(find('dialog a').href, row.imageSourceUrl);
    assert.equal(find('dialog a').target, '_blank');
    assert.match(find('dialog a').rel, /noopener noreferrer/);
    await act(async () => find('dialog button').click());
    assert.equal(find('dialog'), null);
    await render({}, lang);
    assert.equal(find('.cup-source-button'), null);
    assert.equal(find('input[data-image-source]').value, '');
    await render({...row, videoSourceUrl: youtube}, lang);
    assert.equal(find('.cup-source-button'), null);
    assert.equal(find('input[data-image-source]'), null);
  }
  assert.equal(votes, 0);
  const invalid = {...row, imageSourceUrl: 'javascript:bad'};
  await render(invalid, 'ko');
  assert.equal(imageSourceError([row,invalid], 'ko'), '#2 ' + copy.ko[6]);
  assert.equal(find('.cup-source-button'), null);
  await act(async () => root.unmount());
  dom.window.close();
});
