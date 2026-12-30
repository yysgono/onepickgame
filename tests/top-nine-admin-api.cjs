const assert = require('node:assert/strict');
const {createClient} = require('@supabase/supabase-js');
const languages = require('../src/utils/siteLanguages.json');
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const titles = Object.fromEntries(languages.map(([code]) => [code, 'Pick 9 ' + code]));
const presets = Array.from({length:2001}, (_, i) => ({
  source_worldcup_id:id(i), enabled:i!==1, topic:i===0?'songs':'games',
  sort_order:i*3+1, title_translations:i===1368?{...titles}:{en:'Nine '+i}
}));
const fixtures = {
  top_nine_templates:presets,
  top_nine_thumbnails:presets.map(row=>({source_worldcup_id:row.source_worldcup_id, image_url:'image-'+row.source_worldcup_id})),
  worldcups:Array.from({length:2002}, (_, i) => ({
    id:id(i), title:'Source '+i, category:'korea', title_translations:{ko:'원본 '+i}
  }))
};
const reads = [], writes = [];
let cap=1000, fault='';

// Run the SDK against an isolated PostgREST stub. Never contact a live database.
async function fetchPage(input, init) {
  const {pathname,searchParams:q} = new URL(input);
  if (init.method === 'POST') {
    assert.equal(pathname,'/rest/v1/rpc/save_top_nine_templates');
    const {p_templates:items} = JSON.parse(init.body);
    assert(items.length > 0 && items.length <= 1000);
    writes.push(items);
    for (const item of items) Object.assign(presets.find(p=>p.source_worldcup_id===item.source_worldcup_id),item);
    return Response.json(items.length);
  }
  const table = pathname.split('/').at(-1);
  const source = table==='worldcups'?'id':'source_worldcup_id';
  assert.equal(q.get('order'),source+'.asc');
  assert.match(new Headers(init.headers).get('prefer'),/count=exact/);
  assert(!q.get('select').split(',').includes('data'));
  if (table==='worldcups') assert.equal(q.get('deleted_at'),'is.null');
  let list=fixtures[table];
  if (q.has(source)) {
    const ids=q.get(source).slice(4,-1).split(',');
    list=list.filter(item=>ids.includes(item[source]));
  }
  const offset=Number(q.get('offset')),size=Number(q.get('limit'));
  reads.push([table,offset,size]);
  let data=list.slice(offset,offset+Math.min(cap,size)),count=list.length;
  if (table==='top_nine_templates' && offset>0) {
    if (fault==='failed') return Response.json({message:'Page failed'},{status:500});
    if (fault==='duplicate') data=list.slice(0,data.length);
    if (fault==='empty') data=[];
    if (fault==='drift') count++;
    if (fault==='missing count') count='*';
    if (fault==='missing translations') data[0]={...data[0],title_translations:null};
  }
  return Response.json(data,{headers:{'content-range':(data.length?offset+'-'+(offset+data.length-1):'*')+'/'+count}});
}
const supabase=createClient('https://admin.test.invalid','local-test',{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:fetchPage}
});
const load=require('./preset-admin-test-loader.cjs')({'../../utils/supabaseClient':{supabase}});
const api=load('src/components/topNine/adminApi.js');
const {snapshot,changedPayloads,toggleRow,moveRow}=load('src/components/presetAdmin/model.js');
(async()=>{
  const rows=await api.loadAdminRows(new AbortController().signal);
  assert.equal(rows.length,2002);
  for(const key of Object.keys(fixtures)) {
    assert.deepEqual(reads.filter(r=>r[0]===key).map(r=>r.slice(1)),[[0,1000],[1000,1000],[2000,1000]]);
  }
  assert.equal(rows[0].topic,'songs');
  assert.equal(rows[1].enabled,false);
  assert.equal(rows[1368].title_translations.ko,'원본 1368');
  assert.equal(rows[1368].enabled,true);
  assert.deepEqual(rows[1368].top_nine_title_translations,titles);
  assert.equal(rows[2000].thumbnail,'image-'+id(2000));
  assert.equal(rows[2001].enabled,false);
  assert.deepEqual(rows[2001].top_nine_title_translations,{});
  const baseline=snapshot(rows);
  assert.equal(changedPayloads(toggleRow(rows,id(1368)),baseline).length,1);
  const moved=changedPayloads(moveRow(rows,id(1368),-1),baseline);
  assert.equal(moved.length,2);
  assert.deepEqual(moved.find(p=>p.source_worldcup_id===id(1368)).title_translations,titles);
  const edited=rows.map((row,i)=>i===1368?{...row,top_nine_title_translations:{...titles,ko:'수정'}}:row);
  const changes=changedPayloads(edited,baseline);
  assert.equal(changes.length,1);
  await api.saveAdminRows(changes,baseline);
  assert.equal(writes.length,1);
  assert.equal(writes[0][0].source_worldcup_id,id(1368));
  cap=413;
  const reopened=await api.loadAdminRows();
  assert.equal(reopened.length,rows.length);
  assert.deepEqual(reopened[1368].top_nine_title_translations,{...titles,ko:'수정'});
  await assert.rejects(api.saveAdminRows(moved,baseline),/다른 곳/);
  await assert.rejects(api.saveAdminRows([{...changes[0],title_translations:{}}],snapshot(reopened)),/누락/);
  cap=1000;
  for (fault of ['failed','duplicate','empty','drift','missing count','missing translations']) {
    await assert.rejects(api.loadAdminRows(),undefined,fault);
  }
  assert.equal(writes.length,1);
  console.log('Top 9 admin: pagination, metadata, sparse ranks, 20 languages, save/reopen, conflicts and incomplete reads passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
