const test = require('node:test');
const assert = require('node:assert/strict');
const {createSearch} = require('../home-search.cjs');
const {LANGUAGES} = require('../src/seo/sitePaths');
const {makeCache} = require('../content-discovery.cjs');
const labels = require('../src/seo/templateDiscoveryCopy.json');

function fixture(rows) {
  const reads = [], previews = [];
  const search = createSearch(async kind => {
    reads.push(kind);
    return {rows:rows[kind] || []};
  }, makeCache(Date.now), async groups => {
    for (const group of groups) {
      assert.ok(group.rows.length <= 5);
      previews.push(...group.rows.map(row => row.href));
    }
    return () => ({image:'cover'});
  }, async () => new Map(), null, makeCache);
  async function find(q, lang='ko', kind='', offset=0) {
    const result = await search({query:{q,lang,kind,offset:String(offset)}}, {setHeader(){},json:value=>value});
    assert.equal(result.partial, false);
    return result.groups;
  }
  return {find,reads,previews};
}

const visible = group => group.rows.slice(0, group.previewCount ?? group.rows.length);

test('distinct board and tier topics lead each preview, without losing public works on subsequent pages', async () => {
  const topics = ['프로게이머', '챔피언', '스킨', '스킬', '스트리머', '로스터'];
  const worldcup = topics.map((topic, i) => ({
    id:'cup'+i, title:'롤 '+topic, is_tier_preset:true,
    tier_preset_title_translations:{ko:'롤 '+topic+' 티어표'}
  }));
  const templates = worldcup.map(cup=>({id:cup.id,top_nine_title_translations:{ko:cup.title+' 구절판'}}));
  const works = Array.from({length:7}, (_, i) => ({
    id:'entry'+i, title:'롤 프로게이머 - '+i, view_count:100-i
  }));
  const f = fixture({worldcup,templates,
    nine:works.map(row=>({...row,source_worldcup_ids:['cup0']})),
    tier:works.map(row=>({...row,source_worldcup_id:'cup0'}))
  });
  const result = await f.find('롤');
  assert.equal(f.reads.length, 5);
  for (const kind of ['tier','nine']) {
    const group = result.find(g=>g.kind===kind);
    assert.equal(group.total,13);
    assert.equal(group.worksLabel,labels.ko[kind+'Works']);
    assert.deepEqual(visible(group).map(r=>r.href.split('/').pop()), ['cup0','cup1','cup2','cup3','cup4']);
    const links = group.works[group.rows[0].href];
    assert.equal(links.length,5);
    const workTitles = works.map((_,i)=>group.rows[0].label+' - '+i);
    assert.deepEqual(links.map(l=>l.label),workTitles.slice(0,5));
    assert.ok(links.every(l=>Object.keys(l).sort().join() === 'href,label' && !f.previews.includes(l.href)));
    const all = [...group.rows];
    for (const offset of [5,10]) {
      const [page] = await f.find('롤','ko',kind,offset);
      assert.equal(page.works,undefined);
      all.push(...page.rows);
    }
    assert.equal(new Set(all.map(r=>r.href)).size,13);
    assert.deepEqual(all.filter(r=>!r.template).map(r=>r.label),workTitles);
  }
  assert.equal(f.reads.length,5);
});

test('short groups fold only single-source duplicates and leave independent and mixed entries visible', async () => {
  const f = fixture({
    worldcup:[{id:'cup',title:'Music'}],
    nine:[['cup'],['cup'],['cup','other'],[],[]].map((ids,i)=>({
      id:String(i), title:'Music '+i, source_worldcup_ids:ids, view_count:10-i
    }))
  });
  for (const lang of LANGUAGES) {
    const [group] = await f.find('Music',lang,'nine');
    assert.ok(labels[lang].nineWorks && labels[lang].tierWorks);
    assert.equal(group.worksLabel,labels[lang].nineWorks);
    assert.deepEqual(visible(group).map(r=>r.label),['Music 0','Music 2','Music 3','Music 4']);
    assert.equal(group.rows.length,5);
    assert.deepEqual(group.works['/'+lang+'/mytop9/0'],[{label:'Music 1',href:'/'+lang+'/mytop9/1'}]);
  }
});

test('League aliases rank above embedded text in every locale, without hiding the latter from more results', async () => {
  const names = ['롤 퀴즈','리그 오브 레전드 스킬','League of Legends champions','LoL skins','브롤스타즈'];
  const f = fixture({quiz:names.map((title,i)=>({
    id:String(i), title, play_count:i===4?1000000:i, content_languages:LANGUAGES
  }))});
  for (const lang of LANGUAGES) {
    for (const term of ['롤','LoL','리그오브레전드','League of Legends']) {
      const [group] = await f.find(term,lang,'quiz');
      assert.deepEqual(visible(group).map(r=>r.label).sort(), names.slice(0,4).sort());
      assert.ok(group.rows.every(r=>r.href.startsWith('/'+lang+'/quiz/')));
      if (term === '롤') assert.equal(group.rows[4].label,'브롤스타즈');
    }
  }
  assert.equal((await f.find('브롤스타즈','ko','quiz'))[0].rows[0].label,'브롤스타즈');
  assert.deepEqual(f.reads,['worldcup','quiz']);
});
