const assert = require('node:assert/strict');
const random = require('../src/components/randomPick/randomPickCopy.json');
const topics = require('../src/components/randomPick/recommendationPages.json');
const topicIntros = require('../src/components/randomPick/topicIntros.json');
const {JSDOM} = require('jsdom');
const nine = require('../src/components/topNine/copy.json');
const { renderRandomHtml } = require('../random-pick-routes.cjs');
const shell = '<html><head></head><body><div id="root"></div></body></html>';
const origin = 'https://example.com';

for (const [lang, copy] of Object.entries(random)) {
  assert.equal(new Set(Object.values(topicIntros[lang])).size, Object.keys(topics).length);
  for (const mode of ['', ...Object.keys(copy.modes), ...Object.keys(topics)]) {
    const intro = topics[mode] ? topicIntros[lang][mode] : mode ? copy.modeDescriptions[mode] : copy.intro;
    assert(intro?.trim() && [...intro].length <= 100, `${lang}/${mode} has concise copy`);
    assert(!intro.includes('\n'), `${lang}/${mode} has no forced line breaks`);
    const html = renderRandomHtml(shell, origin, lang, mode);
    const fragment = JSDOM.fragment(html);
    assert.equal(fragment.querySelector('h1 + p').textContent, intro);
    assert.equal(fragment.querySelector('meta[name="description"]').content, intro);
    assert.equal(fragment.querySelector('meta[property="og:description"]').content, intro);
  }
}

for (const [lang, copy] of Object.entries(nine)) {
  assert(copy.introLines.length >= 2, lang);
  assert.equal(copy.introLines.join(' '), copy.subtitle);
  assert(copy.subtitle.length > 70, lang);
}

console.log('PASS: concise random-picker introductions for all languages, modes and topics; Top 9 introductions preserved');
