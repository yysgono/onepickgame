const {test} = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const {JSDOM} = require('jsdom');
const {createClient} = require('@supabase/supabase-js');
const {createTemplateSitemap,install} = require('../top-nine-template-sitemap.cjs');
const origin='https://www.onepickgame.com';
const id=index=>'11111111-1111-4111-8111-'+String(index).padStart(12,'0');
const photo={image:origin+'/photo.jpg'};
function fixture(rows) {
  const state={calls:[],fail:false,failDetails:false};
  async function read(url) {
    const {pathname,searchParams:params}=new URL(url);
    assert.equal(pathname,'/rest/v1/worldcups');
    assert.equal(params.get('deleted_at'),'is.null');
    const details=params.get('select')==='id,data';
    const filter=params.get('id');
    state.calls.push({details,filter});
    if (state.fail || (details && state.failDetails)) {
      return Response.json({message:'database unavailable'},{status:400});
    }
    const active=rows.filter(row=>!row.deleted_at);
    if (details) {
      assert.match(filter,/^in\.\(.+\)$/);
      const ids=filter.slice(4,-1).split(',');
      return Response.json(active.filter(row=>ids.includes(row.id)));
    }
    assert.equal(params.get('select'),'id,image:data->0->image');
    assert.equal(params.get('order'),'id.asc');
    const page=active.filter(row=>!filter || row.id>filter.slice(3))
      .slice(0,Number(params.get('limit')));
    return Response.json(page.map(row=>({id:row.id,image:row.data?.[0]?.image})));
  }
  state.client=createClient('https://example.com','test-anon',{
    auth:{persistSession:false,autoRefreshToken:false},global:{fetch:read}
  });
  return state;
}
test('all 20 language URLs for non-recommended sources, pagination, caching and concurrent requests',async()=>{
  const rows=Array.from({length:501},(_,i)=>({id:id(i),data:[photo]}));
  const state=fixture(rows),get=createTemplateSitemap(state.client,origin);
  const [first,second]=await Promise.all([get(),get()]);
  assert.equal(first,second);assert.equal(state.calls.length,2);
  assert.equal(state.calls[1].filter,'gt.'+id(499));
  const doc=new JSDOM(first,{contentType:'application/xml'}).window.document;
  const urls=[...doc.querySelectorAll('loc')].map(node=>node.textContent);
  assert.equal(urls.length,501*20);assert.equal(new Set(urls).size,urls.length);
  assert(urls.includes(origin+'/ja/mytop9/templates/'+id(500)));
  await get();assert.equal(state.calls.length,2);
});
test('omit unusable sources in every language but retain later photos and video candidates',async()=>{
  const placeholder={image:'/placeholder.png'};
  const state=fixture([
    {id:id(1),data:[placeholder]},
    {id:id(2),data:[placeholder,photo]},
    {id:id(3),data:[{youtubeUrl:'https://youtu.be/abc123def45'}]},
    {id:id(4),data:[photo],deleted_at:'2026-12-01'},
    {id:id(5),data:[]},
    {id:id(6),data:null},
    {id:id(7),data:[photo]}
  ]);
  const get=createTemplateSitemap(state.client,origin);
  state.failDetails=true;
  await assert.rejects(get(),{message:'database unavailable'});
  state.failDetails=false;
  const xml=await get();
  assert.equal((xml.match(/<url>/g)||[]).length,60);
  for (const i of [1,4,5,6]) assert(!xml.includes(id(i)));
  for (const i of [2,3,7]) assert(xml.includes('/ko/mytop9/templates/'+id(i)));
  assert.equal(state.calls.at(-1).filter,'in.('+[1,2,3,5,6].map(id).join(',')+')');
});
test('database failure is retried on the next call; invalid rows do not enter the sitemap',async()=>{
  const state=fixture([{id:id(1),data:[photo]},{id:'invalid',data:[photo]},{id:id(1),data:[photo]}]);
  const get=createTemplateSitemap(state.client,origin);
  state.fail=true;await assert.rejects(get(),{message:'database unavailable'});
  state.fail=false;const xml=await get();
  assert.equal((xml.match(/<url>/g)||[]).length,20);assert(!xml.includes('invalid'));
});
test('route returns XML and non-cacheable 503 on failure',async()=>{
  const state=fixture([{id:id(1),data:[photo]}]);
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

test('news brackets omit only their My Top 9 pages, in every locale and before any source read',async()=>{
  const excluded = require('../src/utils/topNineTemplateExclusions.json');
  const languages = Object.keys(require('../src/components/topNine/copy.json'));
  const {renderWorldcupCreationLinks} = require('../src/seo/worldcupEntryInfo.cjs');
  const {eligibleTemplateIds} = require('../src/utils/topNineSourceMedia.js');
  const normal = {id:id(101),title:'Regular bracket',data:[photo]};
  const news = excluded.map(value=>({id:value,title:'News',data:[photo]}));
  const rows = [...news,normal];
  assert.equal(new Set(excluded).size,20);
  assert.equal(languages.length,20);
  const state=fixture(rows);
  const xml=await createTemplateSitemap(state.client,origin)();
  assert.equal((xml.match(/<url>/g)||[]).length,languages.length);
  assert.deepEqual([...await eligibleTemplateIds(state.client,rows)], [normal.id]);
  assert.equal((await eligibleTemplateIds(state.client,excluded.map(id=>({id})))).size,0);
  assert.equal(state.calls.length,1);
  let route, legacy;
  require('../top-nine-template-routes.cjs')({use(fn){route=fn;}},state.client,origin);
  require('../top-nine-routes.cjs')({use(fn){legacy=fn;}},origin,state.client);
  const missing = {
    setHeader(){},status(code){assert.equal(code,404);return this;},
    send(body){assert.equal(body,'Not found');return true;}
  };
  for(const lang of languages){
    assert.ok(xml.includes('/'+lang+'/mytop9/templates/'+normal.id));
    assert.ok(renderWorldcupCreationLinks(normal,lang,origin).includes('/mytop9/templates/'));
    for(const cup of news){
      const path='/'+lang+'/mytop9/templates/'+cup.id;
      assert.ok(!xml.includes(path));
      const links=renderWorldcupCreationLinks(cup,lang,origin);
      assert.ok(!links.includes('/mytop9/templates/'));
      assert.ok(links.includes('/tier-list/create/'+cup.id));
      assert.equal(await route({path,query:{}},missing,assert.fail),true);
      assert.equal(await route({path:'/server.js',query:{seo:'top-nine-template',lang,id:cup.id.toUpperCase()}},missing,assert.fail),true);
      assert.equal(await legacy({path:'/'+lang+'/mytop9',query:{template:cup.id}},missing,assert.fail),true);
    }
  }
  assert.equal(state.calls.length,1);
});
