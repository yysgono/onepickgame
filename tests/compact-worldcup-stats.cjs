const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const compact = require('../src/utils/compactWorldcupStats');
const {loadPublicStats, rankPublicStats, renderPublicStats} = require('../worldcup-public-stats.cjs');
const {publicReads} = require('../public-page-guard.cjs');
const {makeCache} = require('../content-discovery.cjs');
const {entryRanking} = require('../src/utils/worldcupRanking');

const rpc = 'opg_worldcup_stats_compact_v1';
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const cup = {id: id(5000), data: Array.from({length: 1201}, (_, i) =>
  ({id: id(i), name: 'Current ' + i, image: 'https://example.org/' + i}))};
const tuples = cup.data.map((c, i) => [c.id, i, i+1, 2000, 3000, 1, 2, 3, 4]);
const args = {p_cup_id:cup.id, p_from:null, p_to:null};
function browser(client) {
  const storage = Object.create({
    getItem(k) { return this[k] || null; },
    setItem(k,v) { this[k] = v; },
    removeItem(k) { delete this[k]; }
  });
  const modules = {'./utils/supabaseClient':{supabase:client}, './utils/compactWorldcupStats':compact};
  function load(file) {
    const {code} = babel.transformSync(fs.readFileSync(file, 'utf8'), {
      configFile:false, babelrc:false, plugins:['@babel/plugin-transform-modules-commonjs']
    });
    const exports = {};
    new Function('require','exports','sessionStorage',code)(key => modules[key] || {}, exports, storage);
    return exports;
  }
  modules['./utils/statsCache'] = load('src/utils/statsCache.js');
  return {storage, ...load('src/utils.js')};
}

test('large counts share only tuples and restore current labels across cache hits and all periods',async()=>{
  const calls = [];
  const {storage, fetchWinnerStatsFromDB:read, invalidateStatsCache:clear} = browser({
    async rpc(name, p) {
      calls.push([name,p]);
      return name === rpc ? {data:tuples} : {data:[{candidate_id:id(0),name:'old',win_count:'7'}]};
    }
  });
  const roster = cup.data.slice();
  roster[0] = {...roster[0],name:'Edited',image:'new.webp'};
  const [a,b] = await Promise.all([read(cup.id,null,cup.data),read(cup.id,null,roster)]);
  assert.deepEqual(calls,[[rpc,args]]);
  assert.equal(a.length,1201);
  assert.equal(a[0].name,'Current 0');
  assert.equal(b[0].image,'new.webp');
  assert.equal((await read(cup.id,null,roster))[0].name,'Edited');
  assert.equal(calls.length,1);
  assert.equal(b[1200].user_total_games,4);
  assert.equal(b[1200].match_wins,1201);
  assert.doesNotMatch(JSON.stringify(storage),/Current|example.org|new.webp/);
  await read(cup.id,'2026-12-20',cup.data);
  await read(cup.id,{from:'2026-12-01',to:'2026-12-31'},cup.data);
  assert.deepEqual(calls[1],[rpc,{...args,p_from:'2026-12-20'}]);
  assert.deepEqual(calls[2],[rpc,{...args,p_from:'2026-12-01',p_to:'2026-12-31'}]);
  assert.equal((await read(cup.id,null,roster.slice(0,16)))[0].win_count,7);
  assert.deepEqual(calls[3],['get_winner_stats',args]);
  clear(cup.id);
  assert.equal(Object.keys(storage).length,0);
});

test('invalidated in-flight reads never repopulate the cache, malformed snapshots are rejected',async()=>{
  const first = Promise.withResolvers();
  let n=0;
  const {storage,fetchWinnerStatsFromDB:read,invalidateStatsCache:clear} = browser({
    rpc:()=> ++n === 1 ? first.promise : {data:n === 2 ? [tuples[0],tuples[0]] : tuples}
  });
  const pending = read(cup.id,null,cup.data);
  clear(cup.id);
  await assert.rejects(read(cup.id,null,cup.data),/Invalid candidate/);
  first.resolve({data:tuples});
  await pending;
  assert.equal(Object.keys(storage).length,0);
  await read(cup.id,null,cup.data);
  assert.equal(n,3);
  assert.throws(()=>compact.expandStats([tuples[0].slice(0,8)],'compact'));
  assert.throws(()=>compact.expandStats([[id(1),-1,1,2,3,0,0,0,0]],'compact'));
});

test('server includes the true winner beyond 1,000 without exposing member counters', async()=>{
  const client = {rpc(name,p){
    assert.equal(name,rpc); assert.deepEqual(p,args);
    return {abortSignal(signal){assert(signal instanceof AbortSignal);return {data:tuples};}};
  }};
  const snapshot = await loadPublicStats(client,cup);
  assert.equal(snapshot.status,'ready');
  assert.equal(snapshot.rows.length,10);
  assert.equal(snapshot.totalPlays,1200*1201/2);
  assert.equal(rankPublicStats(cup,snapshot.rows,'en')[0].name,'Current 1200');
  assert.doesNotMatch(JSON.stringify(snapshot),/user_|example.org/);
  const broken = {rpc(){return {abortSignal(){return {data:[tuples[0],tuples[0]]};}};}};
  assert.equal((await loadPublicStats(broken,cup)).status,'unavailable');
});

test('5k public snapshot caches only ten rows, preserving ties, roster edits and lifetime votes',async()=>{
  const roster={id:cup.id,data:Array.from({length:5000},(_,i)=>({
    id:id(i),name:'Candidate '+i,name_translations:{ko:'후보 '+i}
  }))};
  const values=roster.data.map(({id:key},i)=>[key,Math.floor(i/4),i+1,6000,5000,1,2,3,4]);
  values.push([id(5001),5000,5000,6000,5000,1,2,3,4]); // removed winner
  const full=compact.expandStats(values,'compact');
  let clock=1, calls=0;
  const client={rpc(){calls++;return {abortSignal(){return {data:values};}};}};
  const read=publicReads(makeCache,loadPublicStats,()=>clock).stats;
  const [snapshot,parallel]=await Promise.all([read(client,roster),read(client,roster)]);
  assert.equal(calls,1);
  assert.deepEqual(parallel,snapshot);
  assert.equal(snapshot.rows.length,10);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot))<2048);
  assert.doesNotMatch(JSON.stringify(snapshot),/Candidate|후보|user_/);
  const server=fs.readFileSync('server.js','utf8');
  const begin=server.indexOf('const rows = snapshot.rows || []');
  const end=server.indexOf('const {leaders} = ranking;',begin);
  assert.ok(begin>=0 && end>begin);
  const getRanking=new Function('require','worldcup','snapshot','lang',server.slice(begin,end)+'return ranking;');
  const renamed={...roster,data:roster.data.slice()};
  renamed.data[4999]={id:id(4999),name:'Fresh name',name_translations:{ko:'새 이름'}};
  const cached=await read(client,renamed);
  assert.equal(calls,1);
  for(const lang of Object.keys(require('../src/seo/worldcupPublicStatsCopy.json'))){
    assert.deepEqual(getRanking(()=>({entryRanking}),renamed,cached,lang),entryRanking(renamed,full,lang));
    assert.equal(renderPublicStats(renamed,lang,cached),renderPublicStats(renamed,lang,{...cached,rows:full}));
  }
  const smaller={...roster,data:roster.data.slice(0,-1)};
  const edited=await read(client,smaller);
  assert.equal(calls,2);
  assert.equal(edited.rows.length,10);
  assert.equal(rankPublicStats(smaller,edited.rows,'en')[0].id,id(4998));
  assert.equal(edited.totalPlays,cached.totalPlays);
  clock+=45000;
  await read(client,smaller);
  assert.equal(calls,3);
});

test('legacy label fallback and missing RPC paginate with an explicit count and ordered IDs',async()=>{
  const values = tuples.map(([candidate_id,win_count,match_wins,match_count,total_games,
    user_win_count,user_match_wins,user_match_count,user_total_games]) => ({
      candidate_id,win_count,match_wins,match_count,total_games,
      user_win_count,user_match_wins,user_match_count,user_total_games,name:'Old name',image:'Old photo'
    }));
  const fields=[];
  const client={rpc(name,p,options){
    if(name === rpc) return {error:{code:'PGRST202'}};
    assert.equal(name,'get_winner_stats'); assert.equal(options.count,'exact');
    return {select(cols){fields.push(cols);return this;},order(key){assert.equal(key,'candidate_id');return this;},
      range(from,to){return {count:values.length,data:values.slice(from,Math.min(to+1,from+800))};}};
  }};
  const read=browser(client).fetchWinnerStatsFromDB;
  const roster=cup.data.slice();
  roster[0]={id:roster[0].id};
  assert.equal((await read(cup.id,null,roster))[0].image,'Old photo');
  assert.equal(fields.length,2);
  assert.ok(fields.every(f=>f.endsWith('name,image')));
  assert.equal((await read(cup.id,null,cup.data)).length,1201);
  assert.equal(fields.length,4);
  assert.ok(fields.slice(2).every(f=>!f.includes('image')));
  const denied={rpc(){return {error:{code:'42501'}};}};
  await assert.rejects(compact.readLargeStats(denied,args,'compact'),e=>e.code==='42501');
});

test('SQL scalar preserves RLS, date bounds and verified voter counts beyond the row cap',async()=>{
  const {PGlite}=require('@electric-sql/pglite');
  const db = new PGlite();
  const sql=name=>fs.readFileSync('supabase/migrations/'+name+'.sql','utf8');
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema opg_internal;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);
      create table worldcups(id uuid primary key,deleted_at timestamptz);
      create table winner_logs(id uuid primary key,cup_id uuid,user_id uuid,created_at timestamptz);
      create table winner_stats(cup_id uuid,user_id uuid,candidate_id uuid,created_at timestamptz,
        name text,image text,win_count integer,match_wins integer,match_count integer,total_games integer);
      grant select on winner_stats to anon,authenticated;
      alter table winner_stats enable row level security;
      create policy visible on winner_stats for select using (name <> 'hidden');
      insert into auth.users values ('${id(6000)}','test@example.test',now(),null);
      insert into worldcups values ('${cup.id}',null);
      insert into winner_logs values (gen_random_uuid(),'${cup.id}','${id(6000)}','2026-12-02');
      insert into winner_stats select '${cup.id}', '${id(6000)}',
        ('00000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid, '2026-12-02',
        case when i=1201 then 'hidden' else 'visible' end,'photo', i,i+1,2000,3000
        from generate_series(0,1201) i;
      insert into winner_stats values ('${cup.id}',null,'${id(0)}','2026-12-01','visible','photo',1,2,3,4);
      begin;
    `+sql('20261227040100_verified_worldcup_votes')+sql('20261231231900_compact_worldcup_stats')+'commit;');
    for(const role of ['anon','authenticated']){
      await db.exec('set role '+role);
      const results=async(from,to)=>(await db.query('select public.'+rpc+'($1,$2,$3) as items',[cup.id,from,to])).rows[0].items;
      const all=await results(null,null);
      assert.equal(all.length,1201);
      assert.deepEqual(all[0],[id(0),1,3,2003,3004,0,1,2000,3000]);
      assert.deepEqual(all[1200],[id(1200),1200,1201,2000,3000,1200,1201,2000,3000]);
      assert.deepEqual(await results('2026-12-01','2026-12-01'),[[id(0),1,2,3,4,0,0,0,0]]);
      assert.deepEqual(await results('2026-12-03',null),[]);
      await db.exec('reset role');
    }
  } finally {await db.close();}
});
