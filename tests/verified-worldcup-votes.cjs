// Run against a disposable DB only. No production keys, users or votes.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'), assert=require('node:assert/strict');
const sql=(name)=>fs.readFileSync('supabase/migrations/'+name+'.sql','utf8');
async function test(){
 const db=new PGlite();
 try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema opg_internal;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);
    create table profiles(id uuid primary key default gen_random_uuid(),nickname text unique);
    create table worldcups(id uuid primary key,deleted_at timestamptz);
    create table winner_logs(id uuid primary key default gen_random_uuid(),cup_id uuid,user_id uuid,created_at timestamptz);
    create table winner_stats(cup_id uuid, user_id uuid, candidate_id uuid, created_at timestamptz,
      name text,image text,win_count integer,match_wins integer,match_count integer,total_games integer);
    grant select on winner_stats to anon,authenticated;
    insert into profiles(nickname) values ('Ai'),('onepickgame'),('ПРИМЕР');
    begin;
  `+sql('20261227040000_unique_member_nicknames')+sql('20261227040100_verified_worldcup_votes')+'commit;');
  for(const name of ['ai',' AI ','OnePickGame','ONEPICKGAME']){
    await assert.rejects(db.query('insert into profiles(nickname) values ($1)',[name]),e=>e.code==='23505');
  }
  await db.exec("insert into profiles(nickname) values('another');update profiles set nickname='Another' where nickname='another'");
  await assert.rejects(db.exec("update profiles set nickname='AI' where nickname='Another'"),e=>e.code==='23505');
  const cup=crypto.randomUUID(), a=crypto.randomUUID(), b=crypto.randomUUID();
  await db.query('insert into worldcups values($1,null)',[cup]);
  for(const [i,email] of ['Same@example.com',' same@EXAMPLE.COM ','second@example.com',null,'pending@example.com','removed@example.com',null].entries()){
    const uid=i===6?null:crypto.randomUUID(), time='2026-12-0'+(i+1);
    if(uid) await db.query('insert into auth.users values($1,$2,$3,$4)',[uid,email,i===4?null:time,i===5?time:null]);
    await db.query('insert into winner_logs(cup_id,user_id,created_at) values($1,$2,$3)',[cup,uid,time]);
    for(const id of [a,b]){
      const win=Number((id===a)===(i!==1));
      await db.query("insert into winner_stats values($1,$2,$3,$4,'name','image',$5,$5,1,1)",[cup,uid,id,time,win]);
    }
  }
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role);
    await assert.rejects(db.query('select * from opg_internal.verified_worldcup_voters($1)',[cup]),/permission denied/);
    const rows=async(from,to)=>(await db.query('select * from get_winner_stats($1,$2,$3)',[cup,from,to])).rows;
    const result=await rows(null,null);
    assert.equal(result.length,2);
    for(const row of result){
      assert.equal(row.total_games,7);
      assert.equal(row.win_count,row.candidate_id===a?6:1);
      assert.equal(row.user_total_games,2);
      assert.deepEqual([row.user_win_count,row.user_match_wins,row.user_match_count],[1,1,2]);
      assert(!Object.keys(row).some(k=>/email|user_id/.test(k)));
    }
    assert.equal((await rows(null,'2026-12-01'))[0].user_total_games,0);
    assert.equal((await rows('2026-12-02','2026-12-02'))[0].user_total_games,1);
    assert.equal((await rows('2026-12-09',null)).length,0);
    await db.exec('reset role');
  }
  console.log('PASS: folded nickname insert/edit, 7 original votes, 2 verified emails, dates, roles, privacy');
 } finally {await db.close();}
}
test().catch(e=>{console.error(e.message);process.exitCode=1});
