'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const { createDiscovery, install } = require('../content-discovery.cjs');
const { LANGUAGES } = require('../src/seo/sitePaths.js');
const { RESULTS_PER_FILE, render } = require('../sitemap-index.cjs');
const { routes } = require('../vercel.json');

const site = 'https://www.onepickgame.com';
const locations = xml => Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
const id = index => '12345678-1234-4000-8000-' + String(index).padStart(12,'0');
const tier = 'tier_lists', nine = 'top_nine_public_boards';
const fixture = () => {
  const state = { now: 1, calls: [], sizes: { [tier]:4851, [nine]:5441 } };
  // Use the installed PostgREST client but never send requests to a database.
  const client = createClient('https://example.invalid', 'test', {
    auth: { persistSession:false, autoRefreshToken:false },
    global: { fetch: async (url, options) => {
      const {pathname,searchParams:q} = new URL(url);
      const table = pathname.split('/').pop(), size = state.sizes[table];
      const method = options.method;
      state.calls.push({table, method, q:Object.fromEntries(q)});
      if (state.fail) return Response.json({code:'57014'}, {status:500});
      if (method === 'HEAD') return new Response(null, {
        headers: { 'content-range': '*/' + size }
      });
      const start = Number(q.get('offset')), end = Math.min(size, start + Number(q.get('limit')));
      if (start > size) return Response.json({ code:'PGRST103' }, {status:416});
      const rows = Array.from({length:end-start}, (_,i) => ({
        id:id(start+i), created_at:'2026-01-01', ...(table === tier && {updated_at:'2026-01-02'})
      }));
      return Response.json(state.rows || rows);
    }}
  });
  state.discovery = createDiscovery(client, () => state.now, {
    absentVisibilityColumns: {tier:['is_public','visibility']}
  });
  state.xml = (kind, part) => state.discovery.sitemap(site, kind, part);
  return state;
};

test('flat root indexes and old submissions agree, counts refresh without a build', async () => {
  const f = fixture();
  const [root, alt, tiers, boards] = await Promise.all(['index','index','tier','nine'].map(k => f.xml(k)));
  assert.equal(root,alt);
  assert.equal(f.calls.length,2);
  assert.ok(f.calls.every(c => c.method === 'HEAD' && c.q.select === 'id'));
  assert.equal(f.calls.find(c => c.table === tier).q.deleted_at,'is.null');
  const urls = locations(root);
  assert.equal(urls.length,36);
  assert.equal(new Set(urls).size,urls.length);
  assert.equal(locations(tiers).length,5);
  assert.equal(locations(boards).length,6);
  for (const url of [...locations(tiers),...locations(boards)]) assert.ok(urls.includes(url));
  for (const path of ['sitemap-tier-lists.xml','sitemap-top-nine.xml']) assert.ok(!urls.includes(site+'/'+path));
  for (const lang of LANGUAGES) assert.ok(urls.includes(site+'/sitemaps/sitemap-'+lang+'-v2.xml'));
  for (const base of ['worldcups','quizzes','tier-templates','top-nine-templates']) assert.ok(urls.includes(site+'/sitemap-'+base+'.xml'));
  assert.ok(urls.includes(site+'/sitemaps/sitemap-blog.xml'));
  f.sizes[tier] = 5001;
  f.sizes[nine] = 5000;
  f.now += 61000;
  const next = await f.xml('index');
  assert.ok(next.includes('sitemap-tier-lists-6.xml'));
  assert.ok(!next.includes('sitemap-top-nine-6.xml'));
  assert.equal(locations(render(site, {tier:100000,nine:100001})).length,226);
  assert.equal(locations(render(site,{tier:0,nine:0})).length,25);
});

test('20 locales exactly once per public result across the old 50,000 URL limit', async () => {
  const f = fixture();
  assert.equal(LANGUAGES.length,20);
  for (const [kind, table, slug] of [['tier',tier,'tier-list'],['nine',nine,'mytop9']]) {
    const size = f.sizes[table];
    let seen = 0;
    for (let n=1; n<=Math.ceil(size/RESULTS_PER_FILE); n++) {
      const [xml,duplicate] = await Promise.all([f.xml(kind,String(n)),f.xml(kind,String(n))]);
      assert.equal(xml,duplicate);
      assert.ok(Buffer.byteLength(xml) < 4500000);
      assert.ok(xml.includes('<lastmod>2026-01-0' + (table === tier ? '2':'1') + 'T00:00:00.000Z</lastmod>'));
      const locs = locations(xml);
      assert.ok(locs.length <= 50000);
      const entries = new Set(locs);
      assert.equal(entries.size,locs.length);
      const end = Math.min(size,n*RESULTS_PER_FILE);
      for (; seen<end; seen++) {
        for (const code of LANGUAGES) assert.ok(entries.delete(site+'/'+code+'/'+slug+'/'+id(seen)));
      }
      assert.equal(entries.size,0);
    }
    assert.equal(seen,size);
    const reads = f.calls.filter(c => c.table === table && c.method === 'GET');
    assert.equal(reads.length, Math.ceil(size/RESULTS_PER_FILE));
    for (const [n,{q}] of reads.entries()) {
      assert.equal(q.select, table === tier ? 'id,created_at,updated_at' : 'id,created_at');
      assert.equal(q.deleted_at, table === tier ? 'is.null' : undefined);
      assert.equal(q.order,'created_at.asc,id.asc');
      assert.equal(+q.offset,n*RESULTS_PER_FILE);
      assert.equal(+q.limit,RESULTS_PER_FILE);
    }
  }
});

test('deleted, unlisted, private and malformed rows never reach result XML', async () => {
  const f = fixture();
  f.rows = [{id:id(1)},{id:id(2),deleted_at:'2026-12-01'},{id:id(3),is_public:false},
    {id:id(4),visibility:'private'},{id:id(5),unlisted:true},{id:'invalid'}];
  for (const kind of ['tier','nine']) {
    const urls = locations(await f.xml(kind,'1'));
    assert.equal(urls.length,20);
    assert.ok(urls.every(url=>url.endsWith(id(1))));
  }
});

test('Express and Vercel rewrites, public index fallback, failed page retry and route isolation', async t => {
  const f=fixture(), app=express();
  install(app,f.discovery,site);
  app.use((_req,res)=>res.status(404).send('next'));
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await require('node:events').once(server,'listening');
  const get=(path,method='GET')=>fetch('http://127.0.0.1:'+server.address().port+path,{method});
  function rewrite(path) {
    const route=routes.find(r=>r.src && r.dest && new RegExp('^'+r.src).test(path));
    assert.ok(route);
    return path.replace(new RegExp('^'+route.src),route.dest);
  }
  f.fail=true;
  const fallback=await get('/sitemap_index-v2.xml');
  assert.equal(fallback.status,200);
  assert.equal(fallback.headers.get('cache-control'),'no-store');
  assert.equal(await fallback.text(),fs.readFileSync(require.resolve('../public/sitemap.xml'),'utf8'));
  const failure=await get('/sitemap-tier-lists-1.xml');
  assert.equal(failure.status,503);
  assert.equal(failure.headers.get('cache-control'),'no-store');
  f.fail=false;
  f.sizes[tier]=1;
  f.sizes[nine]=1001;
  for (const path of ['/sitemap.xml','/sitemap_index-v2.xml','/sitemap-tier-lists.xml','/sitemap-top-nine.xml',
    '/sitemap-tier-lists-1.xml','/sitemap-top-nine-2.xml']) {
    const direct=await get(path), via=await get(rewrite(path));
    assert.equal(direct.status,200);
    assert.equal(via.status,200);
    assert.match(via.headers.get('content-type'),/application\/xml/);
    assert.equal(await direct.text(),await via.text());
    assert.equal((await get(path,'HEAD')).status,200);
  }
  for (const part of ['0','01','2','50001','12345678']) {
    assert.equal((await get('/sitemap-tier-lists-'+part+'.xml')).status,404);
  }
  for (const path of ['/sitemap-tier-templates.xml','/sitemap-top-nine-templates.xml']) assert.equal(await (await get(path)).text(),'next');
});
