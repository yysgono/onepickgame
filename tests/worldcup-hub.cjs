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
  for (const file of ['siteHomeCopy','worldcupHomeCopy']) {
    assert.ok(require('../src/seo/' + file + '.json').ko.description.length <= 80);
  }
});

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
      assert.equal(name,'get_worldcup_weekly_risers');
      return {abortSignal: () => ({data:[{cup_id:rows[2].id,recent:12,previous:3}]})};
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
  assert.equal(ko.items.length,10);
  assert.equal(ko.items[0].title,rows[0].title);
  assert.equal(en.items[0].title,'Cup 0');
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
  assert.equal(ko.items.length,10);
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
