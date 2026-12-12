const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const copy = require('../src/components/randomPick/randomPickCopy.json');
const pages = require('../src/components/randomPick/recommendationPages.json');
const labels = require('../src/components/randomPick/homeRecommendationLabels.json');
const routes = require('../vercel.json').routes;
const origin = 'https://www.onepickgame.com';
const shell = '<html><head><title>old</title><meta name="description" content="old"><link rel="canonical" href="/"></head>' +
  '<body><div id="root"><div class="loading-screen">Loading...</div></div><script src="/static/js/test.js"></script></body></html>';
require('../seo-template.cjs').loadSeoTemplate = async () => shell;
let handler;
require('../random-pick-routes.cjs')({use(fn) {handler = fn;}}, origin);

async function request(query) {
  const res = {
    statusCode: 200, setHeader() {}, type() {return this;},
    status(n) {this.statusCode = n;return this;},
    send(html) {this.html = html;}
  };
  await handler({query}, res, () => assert.fail('Unhandled rewrite'));
  return res;
}

async function run() {
  let count = 0;
  for (const [lang, words] of Object.entries(copy)) {
    const root = '/' + lang + '/random-pick';
    for (const mode of ['', ...Object.keys(words.modes), ...Object.keys(pages)]) {
      const path = root + (mode ? '/' + mode : '');
      const rule = routes.find(r => r.dest && new RegExp('^' + r.src + '$').test(path));
      assert.ok(rule, path);
      const dest = path.replace(new RegExp('^' + rule.src + '$'), rule.dest);
      const res = await request(Object.fromEntries(new URL(dest, origin).searchParams));
      assert.equal(res.statusCode, 200);
      const doc = JSDOM.fragment(res.html);
      assert.equal(doc.querySelectorAll('title').length, 1);
      assert.equal(doc.querySelectorAll('meta[name="description"]').length, 1);
      assert.equal(doc.querySelector('link[rel="canonical"]').href, origin + path);
      assert.equal(doc.querySelector('meta[name="robots"]').content, 'index,follow');
      assert.equal(doc.querySelectorAll('link[hreflang]').length, Object.keys(copy).length + 1);
      assert.equal(doc.querySelector('link[hreflang="x-default"]').href, origin + path.replace('/' + lang + '/', '/ko/'));
      assert.ok(doc.querySelector('script[src="/static/js/test.js"]'));
      assert.equal(doc.querySelector('.loading-screen'), null);
      if (!mode) {
        for (const [slug, topic] of Object.entries(pages)) {
          const href = origin + root + '/' + slug;
          assert.equal(doc.querySelector('a[href="' + href + '"]').textContent, labels[lang][topic.index]);
        }
      }
      count++;
    }
  }
  for (const [lang, mode] of [['xx', ''], ['ko', 'invalid'], ['ko', 'constructor']]) {
    assert.equal((await request({seo:'random-pick', lang, mode})).statusCode, 404);
  }
  console.log('PASS:', count, 'localized random pages, topic links, canonical URLs, hreflang and invalid requests');
}
run().catch(error => {console.error(error);process.exitCode = 1;});
