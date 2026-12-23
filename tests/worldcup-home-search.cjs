const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const {act} = React;
const {LANGUAGES} = require('../src/seo/sitePaths');

function load(file, deps = {}) {
  const mod = {exports:{}};
  const {code} = require('@babel/core').transformSync(fs.readFileSync(file,'utf8'), {
    plugins:['@babel/plugin-transform-modules-commonjs'], configFile:false, babelrc:false
  });
  new Function('module','exports','require',code)(mod,mod.exports,key => deps[key]);
  return mod.exports;
}

test('worldcup search debounces, isolates recent results and handles stale responses', async t => {
  const dom = new (require('jsdom').JSDOM)('<div id="root"></div>');
  global.window = dom.window;
  global.document = dom.window.document;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const root = require('react-dom/client').createRoot(document.getElementById('root'));
  const clock = require('@sinonjs/fake-timers').install({toFake:['setTimeout','clearTimeout','Date']});
  t.after(() => { act(()=>root.unmount()); clock.uninstall(); dom.window.close(); });
  const calls = [];
  let invalidate, current, release, fail = false;
  const usePages = load('src/hooks/useWorldcupHomePages.js',{
    react: React,
    '../utils/contentTrashApi':{subscribeContentChanges:(_,cb)=>{invalidate=cb;}},
    '../utils/worldcupHomePager':load('src/utils/worldcupHomePager.js'),
    '../utils/worldcupHomeApi':{fetchWorldcupHomeRows:async params=>{
      calls.push(params);
      if (fail) throw Error('offline');
      if (params.search==='slow') await new Promise(resolve=>{release=resolve;});
      const [{offset,limit}] = params.requests;
      const items = Array.from({length:limit},(_,i)=>({id:params.search+(offset+i)}));
      return {rows:{search:{items,offset,total:8}}, totals:{search:8}};
    }}
  }).default;
  function Page(props) { current = usePages(props); return null; }
  const props = {enabled:true,includeDeferred:true,includeActivity:false,sorts:{},pageSize:1};
  const render = async patch => {
    Object.assign(props,patch);
    await act(async()=>{root.render(React.createElement(Page,props));});
  };
  const tick = async ms=>act(async()=>{await clock.tickAsync(ms);});
  assert.equal(LANGUAGES.length,20);
  for(const searchScope of LANGUAGES) {
    const n = calls.length;
    await render({searchScope,search:'A'});
    assert.equal(current.cups.length,0);
    await tick(100);
    await render({search:'B'});
    await tick(249);
    assert.equal(calls.length,n);
    await tick(1);
    assert.equal(calls.length,n+1);
    assert.equal(current.cups[0].id,'B0');
    await render({search:'C'});
    assert.ok(current.replacing);
    assert.equal(current.cups[0].id,'B0');
    await tick(300);
    assert.equal(current.cups[0].id,'C0');
    await render({search:'B'});
    await tick(1);
    assert.equal(current.cups[0].id,'B0');
    assert.equal(calls.length,n+2);
  }
  await act(async()=>{await current.loadMore('search',3);});
  assert.equal(current.cups.length,3);
  assert.equal(calls.at(-1).requests[0].offset,1);
  await render({search:'slow'});
  await tick(300);
  const stale = calls.at(-1);
  await render({search:'C'});
  await tick(5);
  await act(async()=>release());
  assert.ok(stale.signal.aborted);
  assert.equal(current.cups[0].id,'C0');
  async function fresh(patch) {
    const n = calls.length;
    await render(patch);
    await tick(300);
    assert.equal(calls.length,n+1);
  }
  await tick(31000);
  await fresh({search:'B'});
  await fresh({sorts:{search:'latest'}});
  await fresh({creator:'owner'});
  await fresh({search:'C'});
  await fresh({search:'B'});
  await fresh({creator:'',searchScope:'user2'});
  fail = true;
  await act(async()=>invalidate());
  await tick(300);
  assert.ok(current.error);
  assert.equal(current.cups.length,0);
  fail = false;
  await act(async()=>current.retry());
  await tick(300);
  assert.equal(current.error,null);
  assert.equal(current.cups[0].id,'B0');
  await fresh({pageSize:3});
  assert.equal(current.cups.length,3);
});
