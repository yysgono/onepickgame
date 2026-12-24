const {test} = require('node:test');
const assert = require('node:assert/strict');
const topics = require('../worldcup-collections.json');
const {LANGUAGES} = require('../src/seo/sitePaths');
const {topicLinks, hubFooterLinks, COLLECTION_SLUGS, getCategorySeo} = require('../src/seo/categorySeo');
const {PAGE_SIZE} = require('../src/seo/worldcupDirectory');
const {createDirectory} = require('../worldcup-directory.cjs');
const {makeCache} = require('../content-discovery.cjs');
const {isInteractive, hideHeaderBanner} = require('../src/ads/mobilePolicy');

test('distinct localized topics use the existing food listing once', () => {
  assert.deepEqual(Object.keys(topics), COLLECTION_SLUGS);
  for (const lang of LANGUAGES) {
    const links = topicLinks(lang);
    const footer = hubFooterLinks(lang).map(row => row.href);
    assert.equal(new Set(footer).size, footer.length);
    assert.ok(links.every(row => footer.includes(row.href)));
    assert.equal(new Set(links.map(link => link.href)).size, 7);
    assert.equal(links.filter(link => link.slug === 'food').length, 1);
    for (const {slug,label,href} of links) {
      const meta = getCategorySeo(lang, slug);
      assert.ok(label && meta.title && meta.description);
      assert.equal(href, '/' + lang + '/' + meta.slug);
      assert.doesNotMatch(meta.title + meta.description, /undefined|\{category\}/);
      if (lang === 'ko') assert.ok(meta.description.length <= 80);
      if (slug !== 'food') {
        assert.equal(getCategorySeo(lang,slug,2),null);
        assert.ok(topics[slug].length > 1 && topics[slug].length <= PAGE_SIZE);
        assert.equal(new Set(topics[slug]).size,topics[slug].length);
      }
    }
  }
});

for (const file of ['siteHomeCopy','worldcupHomeCopy']) {
  test(file + ' Korean description fits 80 characters', () => {
    assert.ok(require("../src/seo/" + file + ".json").ko.description.length <= 80);
  });
}

function fixture({offline = false} = {}) {
  const rows = [...new Set(Object.values(topics).flat())].map((id, i) => ({
    id, title:'후보 ' + i, title_translations:{en:'Cup ' + i}, category:'game',
    created_at:String(i).padStart(4,'0')
  }));
  let visible = rows;
  let rankings = 0;
  const client = {
    rpc(name) {
      if (offline) throw Error('timeout');
      assert.equal(name,'get_worldcup_home_charts');
      return {abortSignal: () => ({data:{last24h:[{cup_id:rows[8].id,plays:8}],rising:[{cup_id:rows[2].id,recent:12,previous:3}]}})};
    },
    from() { throw Error('preview temporarily unavailable'); }
  };
  const directory = createDirectory({
    now:Date.now, makeCache, client,
    loadPlayCounts:async () => {
      rankings++;
      return new Map(rows.map(({id},i) => [id,rows.length-i]));
    },
    read:async (kind, fields, apply) => {
      let data = visible;
      apply({
        order() { return this; },
        limit(n) { data=data.slice(0,n); return this; },
        in(k,ids) { data=data.filter(row => ids.includes(row[k])); return this; },
        eq(k,id) { data=data.filter(row => id===row[k]); return this; }
      });
      return data;
    }
  });
  return {directory, rows, hide: () => { visible=[]; }, calls:() => rankings};
}

test('public lists reuse one ranking and localize the compact preview without leaking translations',async () => {
  const {directory, rows, calls} = fixture();
  const ko = await directory('ko',1,{preview:true});
  const en = await directory('en',1,{preview:true});
  assert.equal(ko.items.length,5);
  assert.equal(ko.items[0].title,rows[0].title);
  assert.equal(en.items[0].title,'Cup 0');
  assert.equal(en.last24h[0].title,'Cup 8');
  assert.equal(ko.last24h[0].plays,8);
  assert.equal(ko.rising[0].delta,9);
  assert.equal(ko.recent[0].id,rows.at(-1).id);
  assert.equal(ko.recent.length,5);
  assert.doesNotMatch(JSON.stringify(ko), /title_translations|Cup 0/);
  for (const topic of COLLECTION_SLUGS) {
    const group = await directory('ko',1,{topic});
    assert.deepEqual(group.items.map(row=>row.id),rows.filter(row => topics[topic].includes(row.id)).map(row=>row.id));
  }
  assert.equal(calls(),1);
  await assert.rejects(directory('ko',1,{topic:'toString'}));
  await assert.rejects(directory('ko',1,{topic:'vtubers',preview:true}));
  await assert.rejects(directory('ko',2,{topic:'vtubers'}));
});

test('optional ranking failure keeps the hub usable and random entry rechecks visibility',async () => {
  const {directory,rows,hide} = fixture({offline:true});
  const ko = await directory('ko',1,{preview:true});
  assert.equal(ko.items.length,5);
  assert.deepEqual(ko.rising,[]);
  const id = await directory.random();
  assert.ok(rows.some(row=>row.id===id));
  hide();
  assert.equal(await directory.random(),null);
});

test('mobile protections apply to interaction routes without suppressing results or listings',() => {
  for (const tail of ['select-round/123','match/123/16','tier-list/create/a','quiz/a','mytop9','mytop9/templates/a']) {
    assert.ok(isInteractive('/ko/'+tail) && hideHeaderBanner('/en/'+tail+'/'));
  }
  for (const tail of ['quiz','tier-list','mytop9/a','result/a','category/food','ideal-type-world-cup']) {
    assert.ok(!isInteractive('/ko/'+tail));
  }
  assert.ok(hideHeaderBanner('/ko/ideal-type-world-cup'));
});

test('all locales show popular, 24-hour completions and weekly growth in order', () => {
  const {JSDOM} = require('jsdom');
  const {createElement} = require('react');
  const {renderToStaticMarkup} = require('react-dom/server');
  const Directory = require('../src/components/WorldcupDirectory');
  const copy = require('../src/seo/worldcupHubCopy.json');
  const items = Array.from({length:10}, (_,i) => ({id:String(i), title:'Game '+i, plays:10-i, category:'game', image:i===6 ? undefined : '/cover-'+i+'.webp'}));
  for (const lang of LANGUAGES) {
    const render = last24h => new JSDOM(renderToStaticMarkup(createElement(Directory, {
      directory:{items, page:1, total:100, preview:true, lang, last24h, rising:[{...items[9],delta:2}]}
    }))).window.document;
    const d = render(items.slice(5));
    assert.deepEqual([...d.querySelectorAll('.cup-charts > *')].map(x=>x.className),
      ['cup-popular-chart','cup-activity cup-activity-last24h','cup-activity cup-activity-rising']);
    assert.equal(d.querySelectorAll('.cup-chart-list li').length,5);
    assert.equal(d.querySelectorAll('.cup-activity-last24h li').length,5);
    assert.equal(d.querySelectorAll('.cup-activity-last24h img').length,4);
    assert.equal(d.querySelector('.cup-activity-rising img').getAttribute('src'),'/cover-9.webp');
    assert.equal(d.querySelector('.cup-activity-last24h img').getAttribute('loading'),'lazy');
    assert.equal(d.querySelector('.cup-activity-last24h a').getAttribute('href'),'/'+lang+'/select-round/5');
    assert.ok(d.querySelector('.cup-activity-last24h h2').textContent.includes(copy[lang].last24h));
    assert.equal(d.querySelector('.cup-activity-last24h .cup-change-note').textContent,copy[lang].last24hNote);
    assert.equal(render([]).querySelector('.cup-last24h-empty').textContent,copy[lang].last24hEmpty);
    assert(!d.querySelector('[action="/api/worldcup-random"]'));
  }
});
