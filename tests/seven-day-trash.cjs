// Run with @electric-sql/pglite installed as a test-only dependency.
// Isolated database. No production data, no external scheduler.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { randomUUID } = require('node:crypto');
const migration = fs.readFileSync(__dirname + '/../supabase/migrations/20261228144543_seven_day_trash_auto_purge.sql', 'utf8');
const [schema, schedule] = migration.split('-- Scheduling is installed');
assert.match(schedule, /cron\.schedule\('onepick-trash-purge-7d','\*\/5 \* \* \* \*','select opg_trash\.purge_due\(\)'\)/);
const types = {worldcup:'worldcups','tier-list':'tier_lists',quiz:'quizzes'};
const db = new PGlite();
async function first(sql, args=[]) { return Object.values((await db.query(sql,args)).rows[0])[0]; }
async function main() {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$select null::uuid$$;
    create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
    create function public.account_site_admin() returns boolean language sql as $$select false$$;
    create function public.can_publish_site_content() returns boolean language sql as $$select current_setting('test.publisher',true)='yes'$$;
    create table site_content_trash_events(kind text,content_id uuid,action text,actor_id uuid);
    create table site_trash_media(kind text,content_id uuid);
    create function retain_site_trash_media(text,uuid) returns void language sql as $$insert into site_trash_media values ($1,$2)$$;
    create table fixed_worldcups(worldcup_id uuid);
    create table worldcup_head_to_head(cup_id text);
    create function guard_content_trash() returns trigger language plpgsql as $$begin return new;end$$;
  `);
  for(const tab of Object.values(types)) {
    await db.exec(`create table ${tab}(id uuid primary key,title text,title_translations jsonb,
      deleted_at timestamptz,trash_expires_at timestamptz,deleted_by uuid);
      insert into ${tab} values(gen_random_uuid(),'legacy','{}',now()-interval '40 days',now()-interval '10 days');
      create trigger protect_content_trash before insert or update or delete on ${tab}
      for each row execute function guard_content_trash();`);
  }
  await db.exec("create table winner_logs(cup_id uuid references worldcups on delete cascade)");
  // Existing restore RPC is intentionally unchanged.
  await db.exec(`CREATE OR REPLACE FUNCTION public.restore_site_content(p_kind text, p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$declare tab text; item jsonb;begin
 if not coalesce(public.can_publish_site_content(),false) then raise exception 'Publisher access required';end if;
 tab:=case p_kind when 'worldcup' then 'worldcups' when 'tier-list' then 'tier_lists' when 'quiz' then 'quizzes' end;
 if tab is null then raise exception 'Invalid content';end if;
 execute format('select to_jsonb(t) from public.%I t where id=$1 for update',tab) into item using p_id;
 if item is null or item->>'deleted_at' is null then raise exception 'Trashed content not found';end if;
 perform set_config('onepick.trash_action','restore',true);
 execute format('update public.%I set deleted_at=null,deleted_by=null,trash_expires_at=null where id=$1',tab) using p_id;
 perform set_config('onepick.trash_action','',true);
 delete from public.site_trash_media where kind=p_kind and content_id=p_id;
 insert into public.site_content_trash_events(kind,content_id,action,actor_id) values(p_kind,p_id,'restore',auth.uid());
end $function$;`);
  await db.exec(schema); await db.exec(schema);
  assert.equal(await first('select opg_trash.purge_due()'),0);
  await db.exec("set role authenticated; set test.publisher='no'");
  await assert.rejects(first('select opg_trash.purge_due()'), /permission denied/);
  await assert.rejects(first('select public.list_site_trash()'), /Publisher access/);
  await db.exec("reset role;set test.publisher='yes'");
  for(const [kind,tab] of Object.entries(types)) {
    const id=randomUUID();
    await db.query(`insert into ${tab}(id,title) values ($1,'new')`,[id]);
    await db.exec("set role authenticated");
    const result=await first('select public.trash_site_content($1,$2)',[kind,id]);
    assert.equal(Date.parse(result.trash_expires_at)-Date.parse(result.deleted_at),604800000);
    assert.deepEqual(await first('select public.trash_site_content($1,$2)',[kind,id]),result);
    const items=(await first('select public.list_site_trash($1)',[kind])).items;
    assert.equal(items.find(x=>x.id===id).auto_purge,true);
    assert.equal(items.find(x=>x.title==='legacy').auto_purge,false);
    await assert.rejects(first('select public.purge_site_content($1,$2)',[kind,id]), /retention period/);
    await db.exec('reset role');
    assert.equal(await first('select opg_trash.purge_due()'),0);
    await db.query('select public.restore_site_content($1,$2)',[kind,id]);
    assert.equal(await first('select count(*)::int from opg_trash.pending'),0);
    await db.query('select public.trash_site_content($1,$2)',[kind,id]);
    assert.equal(await first('select opg_trash.purge_one($1,$2,$3)',[kind,id,result.deleted_at]),false);
    await assert.rejects(db.query(`delete from ${tab} where id=$1`,[id]),/Use the trash/);
    if(kind==='worldcup')await db.exec(`insert into fixed_worldcups values('${id}'); insert into worldcup_head_to_head values('${id}');insert into winner_logs values('${id}');`);
    // Advance only this isolated fixture's dates, then exercise the real worker.
    await db.exec(`begin; select set_config('onepick.trash_action','migrate',true);
      update ${tab} set deleted_at=now()-interval '168 hours',trash_expires_at=now() where id='${id}';
      insert into opg_trash.pending(kind,content_id,trashed_at,due_at) select '${kind}',id,deleted_at,trash_expires_at from ${tab} where id='${id}';commit;`);
    assert.equal(await first('select opg_trash.purge_due()'),1);
    assert.equal(await first('select opg_trash.purge_due()'),0);
    assert.equal(await first(`select title from ${tab}`),'legacy');
  }
  for (const tab of ['opg_trash.pending','site_trash_media','fixed_worldcups','winner_logs','worldcup_head_to_head']) {
    assert.equal(await first(`select count(*)::int from ${tab}`),0);
  }
  assert.equal(await first("select count(*)::int from site_content_trash_events where action='purge'"),3);
  console.log('PASS: 3 types, legacy retention, 7-day gate, restore, re-trash, grants, cleanup, idempotence.');
}
main().catch(e=>{console.error(e.message,e.where,e.position);process.exitCode=1}).finally(()=>db.close());
