const assert = require('node:assert/strict');
const { guard, publicReads } = require('../public-page-guard.cjs');
const { makeCache } = require('../content-discovery.cjs');
let now = 100000;
const middleware = guard(() => now);
function visit(seo, view, ip='192.0.2.1', method='GET') {
  const req={method,query:{seo,view},headers:{'x-vercel-forwarded-for':ip}};
  const res={set(k,v){this[k]=v;return this},status(code){this.code=code;return this},send(){return this}};
  return middleware(req,res,()=>200);
}
for(let i=0;i<120;i++) assert.equal(visit('worldcup'),200);
const denied=visit('worldcup-view','result');
assert.equal(denied.code,429);
assert.match(denied['Cache-Control'],/no-store/);
assert.equal(denied['Retry-After'],'2');
assert.equal(visit('worldcup-view','match'),200);
assert.equal(visit('worldcup-sitemap'),200);
assert.equal(visit('worldcup',null,'192.0.2.2'),200);
assert.equal(visit('worldcup',null,undefined,'POST'),200);
now+=500;
assert.equal(visit('tier-preset'),200);
async function check(){
  let calls=0;
  const reads=publicReads(makeCache,async()=>++calls===1?{status:'unavailable'}:{status:'ready',rows:[{}]},()=>now);
  const load=()=>reads.stats(null,{id:'cup'});
  await load();
  await Promise.all([load(),load(),load()]);
  await load();
  assert.equal(calls,2);
  now+=45000;
  await load();
  assert.equal(calls,3);
  let count=0;
  const fetch=async()=>{count++;return [{data:{is_tier_preset:true}},{data:{enabled:false}},{}]};
  for(const tier of [true,true,false,false]) await reads.templates(tier,'cup',fetch);
  assert.equal(count,3);
  now+=20000;
  await reads.templates(true,'cup',fetch);
  assert.equal(count,4);
}
check().catch(err=>{console.error(err);process.exitCode=1});
