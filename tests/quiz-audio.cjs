const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const { JSDOM } = require('jsdom');
const React = require('react');
const { createRoot } = require('react-dom/client');
const { act } = require('react-dom/test-utils');

function load(path, imports) {
  const mod = { exports: {} };
  const { code } = babel.transformSync(fs.readFileSync(path, 'utf8'), {
    presets: ['@babel/preset-react', ['@babel/preset-env', { targets: { node: 'current' } }]],
    configFile: false, babelrc: false,
  });
  new Function('require', 'module', 'exports', code)(key => imports[key] || {}, mod, mod.exports);
  return mod.exports;
}

async function test() {
  let uploaded;
  const bucket = {
    async upload(path, file, options) { uploaded = { path, file, options }; return {}; },
    getPublicUrl(path) { return { data: { publicUrl: '/test/' + path } }; },
  };
  const api = load('src/utils/supabaseQuizApi.js', {
    './supabaseClient': { supabase: { storage: { from(name) { assert.equal(name, 'quiz-audio'); return bucket; } } } },
  });
  const file = { name: 'violin.mp3', size: 32768, type: 'audio/mpeg' };
  for (const bad of [{ ...file, size: 0 }, { ...file, size: 2097153 }, { ...file, type: 'image/png' }]) {
    assert.equal(api.validQuizAudio(bad), false);
  }
  await assert.rejects(api.uploadQuizAudio(file, null), /LOGIN_REQUIRED/);
  const url = await api.uploadQuizAudio(file, 'creator');
  assert.match(uploaded.path, /^creator\/[0-9a-f-]+\.mp3$/);
  assert.equal(url, '/test/' + uploaded.path);
  assert.equal(uploaded.file, file);
  assert.equal(uploaded.options.contentType, 'audio/mpeg');

  const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.org' });
  Object.assign(global, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const Player = load('src/components/QuizAudio.jsx', { react: React }).default;
  const root = createRoot(document.querySelector('#root'));
  const render = (src, lang) => act(async () => root.render(React.createElement(Player, { url: src, lang })));
  await render('/clip1.mp3', 'ko');
  const first = document.querySelector('audio');
  let plays = 0;
  first.play = async () => { plays++; };
  first.currentTime = 2;
  await act(async () => document.querySelector('button').click());
  assert.equal(first.currentTime, 0);
  assert.equal(plays, 1);
  await render('/clip1.mp3', 'en');
  assert.equal(first, document.querySelector('audio'));
  assert.match(document.querySelector('button').textContent, /Replay/);
  await render('/clip2.mp3', 'en');
  assert.notEqual(first, document.querySelector('audio'));
  await render(null, 'en');
  assert.equal(document.querySelector('audio'), null);
  await act(async () => root.unmount());
}
test().then(() => console.log('PASS quiz audio upload, replay, locale switch and source replacement')).catch(e => { console.error(e); process.exitCode = 1; });
