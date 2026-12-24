const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {createDirectory} = require('../worldcup-directory.cjs');
const {makeCache} = require('../content-discovery.cjs');
const {renderHomeBody} = require('../home-seo-support.cjs');
const {CATEGORY_KEYS} = require('../src/seo/categorySeo');
const {PAGE_SIZE, directoryPage, directorySeo} = require('../src/seo/worldcupDirectory');
const {LANGUAGES} = require('../src/seo/sitePaths');

const id = i => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');
const categories = Object.values(CATEGORY_KEYS);
const cups = Array.from({length: 556}, (_, i) => ({
  id: id(i), created_at: new Date(Date.UTC(2026, 0, 1) - i * 1000).toISOString(), category: categories[i % categories.length],
  title: 'Game ' + i, title_translations: {ko:'월드컵 ' + i + ' <script>bad()</script>'}
}));

function fixture() {
  let now = 0, offline = false, reads = 0, counts = 0;
  const sizes = [];
  const client = {
    from(table) {
      const rows = table === 'worldcup_card_previews'
        ? [{cup_id:id(555), top_stats:[{candidate_id:id(123),win_count:8}]}]
        : [{cup_id:id(555),candidate_id:id(123),name:'Winner'}];
      return {
        select(fields) { assert.doesNotMatch(fields.replace("image_urls",""), /user_id|guest_id|image/); return this; },
        in(field, ids) { assert(ids.length <= 10); return this; },
        gt(){return this;}, order(){return this;}, limit(){return this;},
        abortSignal(){return {data:rows};}
      };
    }
  };
  async function read(kind, fields, apply) {
    reads++;
    if (offline) throw Error('offline');
    assert.equal(kind, 'worldcup');
    assert.doesNotMatch(fields, /data|description/);
    let result = cups;
    apply({
      in(field, ids) {
        assert.equal(field,'id');
        assert(ids.length <= PAGE_SIZE);
        sizes.push(ids.length);
        result = cups.filter(cup => ids.includes(cup.id));
        return this;
      },
      order(){return this;}, limit(){return this;}
    });
    return result;
  }
  const loadPlayCounts = async () => {
    counts++;
    return new Map(cups.map((cup,i) => [cup.id,i]));
  };
  const load = createDirectory({client, read, loadPlayCounts, makeCache, now:()=>now});
  return {load, sizes, fail:time=>{offline=true;now=time;}, metrics:()=>({reads,counts})};
}

test('one public read per slice across languages, real winners and a bounded outage fallback', async () => {
  const {load, fail, metrics} = fixture();
  const [ko,en] = await Promise.all([load('ko',1),load('en',1)]);
  assert.deepEqual(metrics(),{reads:2,counts:1});
  assert.equal(ko.total,556);
  assert.equal(ko.items.length,36);
  assert.equal(new Set(ko.items.map(item=>item.category)).size,12);
  assert.equal(en.items[0].title,'Game 555');
  assert.deepEqual(ko.items[0].leader,{name:'Winner',wins:8});
  assert.equal(ko.items[0].plays,555);
  assert(!JSON.stringify(ko).includes('title_translations'));
  fail(301000);
  assert.deepEqual(await load('ko',1),ko);
  await assert.rejects(load('ko',2),/offline/);
  fail(910000);
  await assert.rejects(load('ko',1),/offline/);
});

test('all public games are reachable once. Page URLs, localized links and sitemap agree', async () => {
  const {load} = fixture();
  const {generateLanguageSitemap} = await import('../scripts/generate-sitemap.mjs');
  const seen = new Set();
  for (let page=1; page<=16; page++) {
    const data = await load('ko',page);
    assert.equal(data.items.length,page===16 ? 16 : PAGE_SIZE);
    for (const row of data.items) {
      assert(!seen.has(row.id));
      seen.add(row.id);
    }
  }
  assert.equal(seen.size,cups.length);
  assert.equal((await load('ko',17)).items.length,0);
  for (const value of ['0','-1','1x','01','10000',['2']]) assert.equal(directoryPage(value),null);
  for (const lang of LANGUAGES) {
    const sitemap = generateLanguageSitemap(lang,cups,[]);
    const base = '/' + lang + '/ideal-type-world-cup';
    assert(sitemap.includes(base + '</loc>'));
    assert(sitemap.includes(base + '?page=1</loc>'));
    assert(!sitemap.includes('sort=latest'));
    assert(sitemap.includes(base + '?page=16</loc>'));
    assert(!sitemap.includes(base + '?page=17</loc>'));
    const data = await load(lang,2);
    const html = renderHomeBody(data.items,lang,directorySeo(lang,2),'',data);
    const doc = new JSDOM(html).window.document;
    assert.equal(doc.querySelectorAll('.cup-directory li a').length,36);
    assert.equal(doc.querySelector('.cup-directory a[rel=prev]').getAttribute('href'),base+'?page=1');
    assert.equal(doc.querySelector('.cup-directory a[rel=next]').getAttribute('href'),base+'?page=3');
    assert.equal(doc.querySelector('.cup-directory script'),null);
  }
});

test('preview, pages and languages share rankings. No latest page is prefetched', async () => {
  const {load, sizes, metrics} = fixture();
  const main = await load('ko',1,{preview:true});
  assert.equal(main.items.length,5);
  assert.equal(main.total,556);
  assert.deepEqual(sizes,[10]);
  assert.deepEqual(metrics(),{reads:2,counts:1});
  const first = await load('ko',1);
  assert.deepEqual(first.items.slice(0,5),main.items);
  assert.deepEqual(sizes,[10,36]);
  const latest = await load('ko',1,{sort:'latest'});
  assert.equal(latest.items[0].id, id(0));
  assert.equal(latest.items[0].plays, 0);
  assert.equal(first.items[0].id,id(555));
  assert.equal(latest.items.length,36);
  assert(!latest.items.some(row=>row.leader));
  await load('en',1,{sort:'latest'});
  await load('en',1,{preview:true});
  await load('ko',1);
  assert.deepEqual(sizes,[10,36,36]);
  assert.deepEqual(metrics(),{reads:4,counts:1});
  const second = await load('ko',2,{sort:'latest'});
  assert.equal(second.items[0].id,id(36));
  await assert.rejects(load('ko',2,{preview:true}),/INVALID_DIRECTORY_VIEW/);
});
