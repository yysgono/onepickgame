'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {plan,send} = require('../scripts/ai-images-permit.cjs');
const {prepare} = require('../scripts/ai-images-r2.cjs');

const fixture=path.join(__dirname,'../public/ui/onepick-logo-v78.webp');
const sha=data=>createHash('sha256').update(data).digest('hex');

async function setup(t) {
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'opg-test-'));
  t.after(()=>fs.rm(folder,{recursive:true,force:true}));
  const [entry]=await prepare(folder,[fixture]);
  const file=path.join(folder,entry.key);
  const job=await plan([file,file]);
  const dir=path.join(os.tmpdir(),'opg-new-images-'+job.id);
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  return {file,job,dir,entry};
}

test('one-time plan emits only hashes and validates public readback without credentials',async t=>{
  const {file,job,dir,entry}=await setup(t);
  const data=await fs.readFile(file);
  const {token}=JSON.parse(await fs.readFile(path.join(dir,'plan.json'),'utf8'));
  assert.equal(job.count,1);
  assert.ok(!JSON.stringify(job).includes(token));
  assert.equal(job.sql,"select opg_r2.approve_images('"+sha(token)+"',ARRAY['"+sha(data)+"']::text[]) as approved");
  let writes=0,reads=0;
  const result=await send(job.id,async(url,opts)=>{
    assert.equal(opts.redirect,'error');
    if(opts.method==='POST'){
      assert.equal(new URL(url).pathname,'/functions/v1/opg-new-image');
      assert.equal(opts.headers['x-opg-permit'],token);
      assert.deepEqual(opts.body,data);
      writes++;
      return Response.json({...entry,created:true});
    }
    assert.equal(opts.headers['x-opg-permit'],undefined);
    assert.equal(url,'https://images.onepickgame.com/'+entry.key);
    reads++;
    return new Response(data,{headers:{'content-type':'image/webp','access-control-allow-origin':'https://www.onepickgame.com'}});
  });
  assert.equal(result[0].created,true);
  assert.ok(!JSON.stringify(result).includes(token));
  assert.deepEqual([writes,reads],[1,1]);
  await assert.rejects(send(job.id),/ENOENT/);
});

test('reject oversized batches, path injection, changed files and rejected grants',async t=>{
  await assert.rejects(plan(Array(129).fill(fixture)),/128/);
  await assert.rejects(send('../outside'),/Invalid/);
  const {file,job}=await setup(t);
  const another=await plan([file]);
  await assert.rejects(send(job.id,async()=>Response.json({error:'not_approved_or_expired'},{status:403})),/HTTP 403/);
  await assert.rejects(send(job.id),/ENOENT/);
  await fs.writeFile(file,Buffer.alloc(150001));
  await assert.rejects(send(another.id,()=>assert.fail('no request permitted')),/size/);
});

test('reject a stale local plan before sending and remove its temporary file',async t=>{
  const {dir,job}=await setup(t);
  const file=path.join(dir,'plan.json');
  const state=JSON.parse(await fs.readFile(file,'utf8'));
  state.created-=31*60000;
  await fs.writeFile(file,JSON.stringify(state));
  await assert.rejects(send(job.id,()=>assert.fail('expired plan')),/expired/);
  await assert.rejects(fs.stat(dir),/ENOENT/);
});

test('refuse an incorrect key and never follow a server-supplied public URL',async t=>{
  const {file,job,entry}=await setup(t);
  const data=await fs.readFile(file);
  await assert.rejects(send(job.id,async()=>Response.json({...entry,key:'wrong.webp',created:true})),/rejected/);
  const repeat=await plan([file]);
  const rows=await send(repeat.id,async(url,opts)=>{
    if(opts.method==='POST') return Response.json({...entry,url:'https://example.invalid/',created:false});
    assert.equal(url,'https://images.onepickgame.com/'+entry.key);
    assert.equal(opts.headers['x-opg-permit'],undefined);
    return new Response(data,{headers:{'content-type':'image/webp','access-control-allow-origin':'https://www.onepickgame.com'}});
  });
  assert.equal(rows[0].created,false);
  assert.equal(rows[0].url,'https://images.onepickgame.com/'+entry.key);
});
