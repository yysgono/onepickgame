const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');
const {gameTitleRank} = require('../src/utils/gameTitleRank');
const groups = require('../src/components/topNine/categoryGroups');

function compile(file, mocks) {
  const code = babel.transformSync(fs.readFileSync(path.join(__dirname,'../src/components/topNine',file),'utf8'), {
    configFile:false, babelrc:false, presets:[['@babel/preset-env',{targets:{node:'current'}}],'@babel/preset-react'],
  }).code;
  const mod = {exports:{}};
  Function('require','module','exports',code)(name => mocks[name] || {},mod,mod.exports);
  return mod.exports;
}
const search = compile('searchCategoryBoards.js', {
  '../../utils/gameTitleRank':{gameTitleRank}, './categoryGroups':groups,
});
const defaults = {keyword:'cat', category:'celebrities', sort:'latest', page:0};
function fixture(count=100) {
  const rows = Array.from({length:count},(_,i) => ({
    id:'id-'+String(i).padStart(3,'0'), slots:[], author_id:'member',
    title:['cat','cats','secondary'][Math.floor(i/2)%3],
    category:i%2 ? 'person' : 'celebrities',
    created_at:new Date(Date.UTC(2026,1,1)+i*1000).toISOString(), view_count:Math.floor(i/2)%7,
  }));
  const calls = [];
  const state = {rows,calls,auth:{getUser:async()=>({data:{}})}};
  function ranked(sort,keyword='cat') {
    return rows.filter(x=>!x.private).sort((a,b) =>
      gameTitleRank(b.title,keyword)-gameTitleRank(a.title,keyword) ||
      (sort==='popular' && b.view_count-a.view_count) ||
      Date.parse(b.created_at)-Date.parse(a.created_at) || a.id.localeCompare(b.id));
  }
  state.ranked = ranked;
  state.rpc = (method,params) => {
    if(method==='is_top_nine_moderator')return Promise.resolve({data:false});
    assert.equal(method,'search_top_nine_public_boards');
    const {p_query,p_sort,p_category,p_offset} = params;
    calls.push(params);
    const result = () => {
      if(state.fail)return {error:Error('offline')};
      const match = ranked(p_sort,p_query).filter(r=>p_category==='all'||r.category===p_category);
      return {data:structuredClone(match.slice(p_offset,p_offset+12))};
    };
    return {abortSignal(signal){state.signal=signal;return this;},then(ok){ok(result());}};
  };
  state.from = table => {
    assert.equal(table,'top_nine_public_boards');
    return {select(){return this;},in(_,ids){return state.flagsFail
      ? {error:Error('flags')} : {data:ids.map(id=>({id,design:'cards'}))};}};
  };
  state.load = options => search.searchCategoryBoards(state,{...defaults,...options});
  return state;
}

for (const sort of ['latest','popular']) {
  test('grouped '+sort+' matches the full ranked order with two RPCs per page', async () => {
    const s = fixture();
    let cursor;
    for(let page=0; page<3; page++) {
      const result = await s.load({page,sort,cursor});
      assert.deepEqual(result.data,s.ranked(sort).slice(12*page,12*page+12));
      cursor = result.cursor;
      assert.deepEqual(cursor.offsets,[(page+1)*6,(page+1)*6]);
      assert.equal(cursor.seen.size,(page+1)*12);
      assert.deepEqual(Object.keys(cursor).sort(),['key','offsets','page','seen']);
    }
    assert.deepEqual(s.calls.map(x=>x.p_offset),[0,0,6,6,12,12]);
  });
}

test('ordinary search remains a single offset read; old person alias and direct page entry still work', async () => {
  const s = fixture(49);
  const all = await s.load({page:2,category:'all'});
  assert.deepEqual(all.data,s.ranked('latest').slice(24,36));
  assert.deepEqual(s.calls.map(q=>q.p_offset),[24]);
  const grouped = await s.load({page:2,category:'person'});
  assert.deepEqual(grouped.data,all.data);
  const changed = await s.load({page:1,category:'person',sort:'popular',cursor:grouped.cursor});
  assert.deepEqual(changed.data,s.ranked('popular').slice(12,24));
});

test('exhausted categories stop, unseen rows are rechecked for visibility and edits', async () => {
  const s = fixture(32);
  s.rows.forEach(r=>{r.category='person';});
  const first = await s.load();
  assert.deepEqual(first.cursor.offsets,[null,12]);
  s.ranked('latest')[12].private = true;
  const changed = s.ranked('latest')[12];
  changed.slots = [{src:'edited'}];
  const second = await s.load({page:1,cursor:first.cursor});
  assert.deepEqual(second.data,s.ranked('latest').slice(12,24));
  assert.deepEqual(second.data[0].slots,changed.slots);
  assert.equal(s.calls.length,3);
  const last = await s.load({page:2,cursor:second.cursor});
  assert.equal(last.data.length,7);
  assert.equal(last.cursor,undefined);
});

test('aborted and failed requests never advance offsets, and a new row does not duplicate a visible ID', async () => {
  const s = fixture();
  const {cursor} = await s.load();
  const controller = new AbortController();
  const pending = s.load({page:1,cursor,signal:controller.signal});
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  s.fail=true;
  await assert.rejects(s.load({page:1,cursor}),/offline/);
  s.fail=false;
  s.rows.unshift({...s.rows[0],id:'new',created_at:'2030-01-01'});
  const retried = await s.load({page:1,cursor});
  assert.deepEqual(cursor.offsets,[6,6]);
  assert.equal(retried.data.length,12);
  assert(retried.data.every(row=>!cursor.seen.has(row.id)));
});

test('gallery commits a page after flags succeed, retries without skips and resets after edits or switching searches', async t => {
  const {JSDOM} = require('jsdom');
  const dom = new JSDOM('<div id="root"></div>');
  Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  const React = require('react'), {act} = React;
  const {createRoot} = require('react-dom/client');
  const {Simulate} = require('react-dom/test-utils');
  const s = fixture();
  const Gallery = compile('PublicBoards.js',{
    react:React,'./copy.json':require('../src/components/topNine/copy.json'),
    './searchCopy.json':require('../src/components/topNine/searchCopy.json'),
    './categoryGroups':groups,'./searchCategoryBoards':search,
    './localizedTitle':{loadBoardTitleSources:async()=>[],localizedBoardTitle:r=>r.title},
    './core':{readShared:()=>({slots:[],design:'cards'}),makeShareHash:()=>''},
    'react-router-dom':{Link:p=>React.createElement('a',{href:p.to},p.children)},
    '../../utils/supabaseClient':{supabase:s},
  }).default;
  const root=createRoot(document.getElementById('root'));
  t.after(async()=>{await act(async()=>root.unmount());dom.window.close();});
  const render = (searchTerm,tick=0) => act(async()=>root.render(React.createElement(Gallery,{
    lang:'en',category:'celebrities',hideCategoryNav:true,searchTerm,tick,
  })));
  const click = selector => act(async()=>Simulate.click(document.querySelector(selector)));
  const count = () => document.querySelectorAll('article').length;
  await render('cat');
  const first = document.querySelector('article');
  const container = document.querySelector('.tn-public-cards');
  container.scrollTop = 640;
  s.flagsFail=true;
  await click('.tn-gallery-more');
  assert.equal(count(),12);
  assert(document.querySelector('.tn-gallery-more').disabled);
  s.flagsFail=false;
  await click('[role=alert] button');
  assert.equal(count(),24);
  assert.equal(document.querySelector('article'),first);
  assert.equal(document.querySelector('.tn-public-cards'),container);
  assert.equal(container.scrollTop,640);
  assert.deepEqual(s.calls.map(q=>q.p_offset),[0,0,6,6,6,6]);
  await render('cats');
  await render('cat');
  assert.equal(count(),12);
  assert.deepEqual(s.calls.slice(-4).map(q=>q.p_offset),[0,0,0,0]);
  await click('.tn-gallery-more');
  await render('cat',1);
  assert.equal(count(),12);
  assert.deepEqual(s.calls.slice(-2).map(q=>q.p_offset),[0,0]);
  await click('.tn-sort-filters button');
  assert.equal(s.calls.at(-1).p_sort,'popular');
  assert.equal(s.calls.at(-1).p_offset,0);
});
