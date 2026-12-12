const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {readListing} = require('../src/components/topNine/templateListing.js');
const {templatePageIntro} = require('../src/components/topNine/templateIntroCore.js');
const shell = '<html><head></head><body><div id="root"></div></body></html>';
const origin = 'https://www.onepickgame.com';
const sources = Array.from({length: 61}, (_, i) => ({
  id: '00000000-0000-4000-8000-' + String(i).padStart(12, '0'),
  title: 'Worldcup ' + i,
  top_nine_title_translations: {ko: '최애 ' + i + ' 구절판 만들기'}
}));
const client = {
  rpc(name, options) {
    assert.equal(name, 'search_top_nine_sources');
    assert.equal(options.p_recommended, true);
    const data = sources.slice(options.p_offset, options.p_offset + 30);
    return {data, limit(n) {return {data:data.slice(0,n)};}};
  },
  from(table) {
    return {
      select() {return this;},
      in() {return table === 'top_nine_thumbnails' ? {data:[]} : this;},
      order() {return this;},
      limit() {return {data:[]};},
      range(a, b) {
        const page = sources.slice(a, b + 1);
        if (table === 'top_nine_template_categories') {
          return {data: page.map(row => ({source_worldcup_id: row.id, category: 'games'}))};
        }
        return {data: page};
      }
    };
  }
};

require('../seo-template.cjs').loadSeoTemplate = async () => shell;
const routes = require('../top-nine-routes.cjs');

async function visit(url, db = client) {
  let handler;
  routes({use(fn) {handler = fn;}}, origin, db);
  const res = {
    statusCode: 200, setHeader() {}, type() {return this;},
    status(n) {this.statusCode = n;return this;},
    send(html) {this.html = html;}
  };
  const {searchParams, pathname} = new URL(url, origin);
  await handler({path:pathname, query:Object.fromEntries(searchParams)}, res, () => assert.fail());
  return res;
}

async function run() {
  let reads = 0;
  let handle;
  routes({use(fn) {handle = fn;}}, origin, {
    ...client,
    rpc(name, options) {
      if (!options.p_offset) reads++;
      return client.rpc(name, options);
    }
  });
  const serve = lang => handle({path:'/' + lang + '/mytop9', query:{}}, {
    setHeader() {}, type() {return this;}, send(html) {return html;}
  }, () => assert.fail());
  const [ko, en] = await Promise.all([serve('ko'), serve('en')]);
  assert.match(ko, /최애 0 구절판 만들기/);
  assert.match(en, /hreflang="en" href="https:\/\/www.onepickgame.com\/en\/mytop9"/);
  assert.equal(reads, 1, 'Simultaneous locale requests should share one public listing');
  for (const category of ['', '?category=games']) {
    let url = origin + '/ko/mytop9' + category;
    let previous;
    const seen = new Set();
    for (let page = 1; page <= 3; page++) {
      const res = await visit(url);
      assert.equal(res.statusCode, 200);
      const dom = new JSDOM(res.html);
      const doc = dom.window.document;
      assert.equal(doc.querySelector('link[rel=canonical]').href, url);
      assert.equal(doc.querySelectorAll('link[hreflang]').length, 21);
      assert.equal(doc.querySelector('link[hreflang="en"]').href, url.replace('/ko/', '/en/'));
      assert.equal(doc.querySelector('a[rel=prev]')?.href, previous);
      const rows = [...doc.querySelectorAll('a[href*="/templates/"]')];
      const data = JSON.parse(doc.getElementById('top-nine-list-data').textContent);
      assert.equal(data.page, page);
      assert.equal(rows.length, page === 3 ? 1 : 30);
      assert.equal(data.templates.length, rows.length);
      for (const row of rows) {
        assert.match(row.textContent, /구절판 만들기/);
        seen.add(row.href);
      }
      previous = url;
      url = doc.querySelector('a[rel=next]')?.href;
      dom.window.close();
    }
    assert.equal(seen.size, sources.length);
    assert.equal(url, undefined);
  }
  for (const page of ['0', '-1', '4', '1.5']) {
    assert.equal((await visit('/ko/mytop9?page=' + page)).statusCode, 404);
  }
  const failed = {...client, rpc() {return {error: new Error('Temporary failure')};}};
  assert.equal((await visit('/ko/mytop9?page=2', failed)).statusCode, 503);
  sources.pop();
  assert.equal((await readListing(client, 'all', 2)).hasNext, false);
  const data = sources.map((row,i) => ({image: origin + '/' + i + '.jpg', name:'후보' + i}));
  const intro = n => templatePageIntro({...sources[0], data:data.slice(0,n)}, 'ko');
  assert.match(intro(8), /내 사진/);
  assert.doesNotMatch(intro(9), /게임으로/);
  assert.match(intro(10), /후보0, 후보1, 후보2 등 후보 10개/);
  console.log('PASS: 61 templates, category pagination, locale links, last page, errors and candidate summaries');
}
run().catch(error => {console.error(error);process.exitCode = 1;});
