const {test} = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const {JSDOM} = require('jsdom');
const {createTemplateSitemap,install} = require('../top-nine-template-sitemap.cjs');
const origin='https://www.onepickgame.com';
const id=index=>'11111111-1111-4111-8111-'+String(index).padStart(12,'0');
function fixture(rows) {
  const state={calls:[],fail:false};
  state.client={rpc(name,args) {
    assert.equal(name,'search_top_nine_sources');
    assert.equal(args.p_recommended,false);
    state.calls.push(args);
    return {abortSignal(){return this;},then(resolve,reject){
      return Promise.resolve(state.fail?{error:Error('database unavailable')}:{data:rows.slice(args.p_offset,args.p_offset+30)})
        .then(resolve,reject);
    }};
  }};
  return state;
}
test('all 20 language URLs for non-recommended sources, pagination, caching and concurrent requests',async()=>{
  const rows=Array.from({length:61},(_,i)=>({id:id(i)}));
  const state=fixture(rows),get=createTemplateSitemap(state.client,origin);
  const [first,second]=await Promise.all([get(),get()]);
  assert.equal(first,second);assert.equal(state.calls.length,3);
  const doc=new JSDOM(first,{contentType:'application/xml'}).window.document;
  const urls=[...doc.querySelectorAll('loc')].map(node=>node.textContent);
  assert.equal(urls.length,61*20);assert.equal(new Set(urls).size,urls.length);
  assert(urls.includes(origin+'/ja/mytop9/templates/'+id(60)));
  await get();assert.equal(state.calls.length,3);
});
test('database failure is retried on the next call; invalid rows do not enter the sitemap',async()=>{
  const state=fixture([{id:id(1)},{id:'invalid'},{id:id(1)}]);
  const get=createTemplateSitemap(state.client,origin);
  state.fail=true;await assert.rejects(get(),/database unavailable/);
  state.fail=false;const xml=await get();
  assert.equal((xml.match(/<url>/g)||[]).length,20);assert(!xml.includes('invalid'));
});
test('route returns XML and non-cacheable 503 on failure',async()=>{
  const state=fixture([{id:id(1)}]);
  const app=express();install(app,state.client,origin);
  const server=app.listen(0,'127.0.0.1');
  try {
    await new Promise(resolve=>server.once('listening',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    const res=await fetch(base+'/sitemap-top-nine-templates.xml');
    assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/application\/xml/);
    assert((await res.text()).includes('/ko/mytop9/templates/'));
    const broken=express();const failure=fixture([]);failure.fail=true;install(broken,failure.client,origin);
    const other=broken.listen(0,'127.0.0.1');
    try {
      await new Promise(resolve=>other.once('listening',resolve));
      const error=await fetch('http://127.0.0.1:'+other.address().port+'/server.js?seo=top-nine-template-sitemap');
      assert.equal(error.status,503);assert.equal(error.headers.get('cache-control'),'no-store');
    } finally {await new Promise(resolve=>other.close(resolve));}
  } finally {await new Promise(resolve=>server.close(resolve));}
});
