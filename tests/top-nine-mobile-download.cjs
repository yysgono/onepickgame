const fs = require('node:fs');
const assert = require('node:assert/strict');
const babel = require('@babel/core');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<button id="before">Before</button><div id="root"></div>', { url: 'https://www.onepickgame.com/ko/mytop9/test' });
Object.assign(global, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
const React = require('react');
const { act } = React;
const { createRoot } = require('react-dom/client');
const { Simulate } = require('react-dom/test-utils');
const copy = require('../src/components/topNine/copy.json');
const help = require('../src/components/topNine/imageDownloadCopy.json');
let downloaded = 0;
const moduleShim = { exports: {} };
const { code } = babel.transformSync(fs.readFileSync('src/components/topNine/ImageDownload.js', 'utf8'), {
  presets: [['@babel/preset-env', { targets: { node: 'current' } }], '@babel/preset-react'],
  configFile: false, babelrc: false,
});
const mocks = {
  react: React, 'react-dom': require('react-dom'), './media': { downloadBlob: () => { downloaded++; } },
  './copy.json': copy, './imageDownloadCopy.json': help, './imageDownload.css': {},
};
new Function('require', 'module', 'exports', code)(name => mocks[name], moduleShim, moduleShim.exports);
const { default: ImageDownload, needsImageSavePreview } = moduleShim.exports;
dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
let created = [], revoked = [];
URL.createObjectURL = () => { const url = 'blob:preview-' + created.length; created.push(url); return url; };
URL.revokeObjectURL = url => revoked.push(url);
let closed = 0, shared;
const blob = new Blob(['image'], { type: 'image/png' });
function setTouch(count) { Object.defineProperty(navigator, 'maxTouchPoints', { value: count, configurable: true }); }
function setDevice(userAgent, platform, touches) {
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
  Object.defineProperty(navigator, 'platform', { value: platform, configurable: true });
  setTouch(touches);
}
(async () => {
  setTouch(0);
  window.matchMedia = () => ({ matches: false });
  assert.equal(needsImageSavePreview(), false);
  for (const [agent, platform, touches, preview] of [
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome', 'Win32', 10, false],
    ['Mozilla/5.0 (X11; Linux x86_64) Chrome', 'Linux x86_64', 5, false],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari', 'MacIntel', 0, false],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari', 'iPhone', 5, true],
    ['Mozilla/5.0 (Linux; Android 15) Chrome', 'Linux armv8l', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari', 'MacIntel', 5, true],
  ]) {
    setDevice(agent, platform, touches);
    window.matchMedia = () => ({ matches: true });
    assert.equal(needsImageSavePreview(), preview, agent);
  }
  const root = createRoot(document.getElementById('root'));
  document.getElementById('before').focus();
  await act(async () => root.render(React.createElement(ImageDownload, { blob, lang: 'ko', onClose: () => closed++ })));
  assert(document.querySelector('dialog[open]'));
  assert.equal(document.querySelector('dialog img').src, 'blob:preview-0');
  assert.equal(document.querySelector('dialog a').download, 'onepickgame-my-top-9.png');
  assert(document.querySelector('dialog p').textContent.includes('길게'));
  navigator.canShare = () => true;
  navigator.share = async data => { shared = data; };
  const save = () => document.querySelector('dialog footer button');
  await act(async () => Simulate.click(save()));
  assert.equal(shared.files[0].name, 'onepickgame-my-top-9.png');
  assert.equal(shared.files[0].type, 'image/png');
  assert.equal(downloaded, 0);
  navigator.share = async () => { throw Object.assign(Error('Cancelled'), { name: 'AbortError' }); };
  await act(async () => Simulate.click(save()));
  assert.equal(document.querySelector('[role=alert]'), null);
  assert.equal(downloaded, 0);
  navigator.share = async () => { throw Error('Blocked'); };
  await act(async () => Simulate.click(save()));
  assert(document.querySelector('[role=alert]'));
  assert(document.querySelector('dialog img'));
  navigator.canShare = () => false;
  await act(async () => Simulate.click(save()));
  assert.equal(downloaded, 1);
  assert.equal(document.querySelector('[role=alert]'), null);
  await act(async () => Simulate.click(document.querySelector('dialog header button')));
  assert.equal(closed, 1);
  assert.deepEqual(Object.keys(help).sort(), Object.keys(copy).sort());
  await act(async () => root.unmount());
  assert.deepEqual(revoked, created);
  assert.equal(document.activeElement.id, 'before');

  const ast = babel.parseSync(fs.readFileSync('src/components/TopNinePage.js', 'utf8'), {
    sourceType: 'module', parserOpts: { plugins: ['jsx'] }, configFile: false, babelrc: false,
  });
  let handler;
  require('@babel/traverse').default(ast, {
    FunctionDeclaration(path) { if (path.node.id?.name === 'download') handler = require('@babel/generator').default(path.node).code; },
  });
  assert(handler);
  const run = new Function('needsImageSavePreview', 'work', 'frames', 'exportPNG', 'slots', 'displayTitle', 'stage',
    'previewNames', 'names', 'design', 'showRanks', 'setDownloadImage', 'downloadBlob', 'countAction', handler + '\nreturn download();');
  for (const mobile of [false, true]) {
    let preview, downloads = 0, workDone;
    const actions = [];
    run(() => mobile, fn => { workDone = fn(() => true); }, {}, async () => blob,
      Array(9).fill(null), 'Title', 'preview', null, true, 'cards', false,
      value => { preview = value; }, () => { downloads++; }, kind => actions.push(kind));
    await workDone;
    assert.deepEqual(actions, ['nine_png']);
    assert.equal(downloads, mobile ? 0 : 1);
    assert.equal(preview, mobile ? blob : undefined);
  }
  console.log('PASS mobile PNG preview, direct file sharing, cancellation, blocked/unsupported saving, URL cleanup, 20 languages and the actual download handler.');
})().catch(error => { console.error(error); process.exitCode = 1; });
