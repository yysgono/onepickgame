set local lock_timeout='1200ms';
do $check$ begin
 if not exists (select from pg_trigger where tgrelid='public.winner_stats'::regclass and tgname='guard_worldcup_candidate_stats_insert' and tgfoid='public.guard_worldcup_candidate_stats_insert()'::regprocedure and tgtype=7 and tgenabled='O') then
 raise exception 'Unexpected candidate guard'; end if;
end $check$;
-- Keep historical denominators: one total_games per candidate, even for
-- short rounds. Only played candidates and counts travel over the network.
create function public.save_worldcup_result_v1(
  p_cup_id uuid, p_winner_id uuid, p_guest_id text, p_language text, p_stats jsonb
) returns integer language plpgsql security invoker set search_path=pg_catalog, pg_temp as $$
declare
  uid uuid := auth.uid();
  gid text := case when uid is null then p_guest_id end;
  pool jsonb;
  saved integer;
  played integer;
  champion integer;
begin
  if p_cup_id is null or p_winner_id is null or
     (uid is null and (gid is null or length(btrim(gid)) < 1 or length(gid)>128)) or
     (uid is not null and p_guest_id is not null) or
     jsonb_typeof(p_stats) is distinct from 'array' then
    raise exception 'Invalid result' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_cup_id::text || ':' || coalesce(uid::text,gid), 7321));
  select w.data into pool from public.worldcups w where w.id=p_cup_id and w.deleted_at is null;
  if jsonb_typeof(pool) is distinct from 'array' or
     jsonb_array_length(p_stats) not between 1 and jsonb_array_length(pool) then
    raise exception 'Invalid tournament' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_stats) as s(id uuid,w integer,m integer)
            group by id having count(*)>1 or id is null or
            not bool_and(coalesce(w between 0 and m and m between 0 and 10000,false))) then
    raise exception 'Invalid counts' using errcode='22023';
  end if;
  delete from public.winner_logs where cup_id=p_cup_id and
    ((uid is not null and user_id=uid) or (uid is null and user_id is null and guest_id=gid));
  insert into public.winner_logs(cup_id,user_id,guest_id,winner_id,page_language)
    values(p_cup_id,uid,gid,p_winner_id,p_language);
  if not found then raise exception 'Winner no longer available' using errcode='23503'; end if;
  delete from public.winner_stats where cup_id=p_cup_id and
    ((uid is not null and user_id=uid) or (uid is null and user_id is null and guest_id=gid));
  with candidates as materialized (
    select distinct on (c->>'id') (c->>'id')::uuid as id,c->>'name' as name,c->>'image' as image
    from jsonb_array_elements(pool) with ordinality a(c,ord)
    order by c->>'id',ord desc
  ), written as (
    insert into public.winner_stats(cup_id,user_id,guest_id,candidate_id,name,image,
                                    win_count,match_wins,match_count,total_games)
    select p_cup_id,uid,gid,c.id,c.name,c.image,(c.id=p_winner_id)::int,
           coalesce(s.w,0),coalesce(s.m,0),1
    from candidates c left join jsonb_to_recordset(p_stats) s(id uuid,w integer,m integer) on s.id=c.id
    returning candidate_id,win_count
  )
  select count(*),count(s.id),count(*) filter(where r.win_count=1 and s.id is not null)
  into saved,played,champion from written r left join jsonb_to_recordset(p_stats) s(id uuid) on s.id=r.candidate_id;
  if played<>jsonb_array_length(p_stats) or champion<>1 then
    raise exception 'Candidate list changed' using errcode='23503';
  end if;
  return saved;
end $$;
revoke all on function public.save_worldcup_result_v1(uuid,uuid,text,text,jsonb) from public;
grant execute on function public.save_worldcup_result_v1(uuid,uuid,text,text,jsonb) to anon,authenticated;
-- Retain the source row lock during candidate edits. Check one indexed set
-- per cup instead of expanding a multi-MB JSON array for every stats row.
create function public.check_winner_stats_batch_v1()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  cid uuid;
  pool jsonb;
  valid_ids jsonb;
begin
  for cid in select distinct cup_id from inserted_stats order by cup_id loop
    select w.data into pool from public.worldcups w where w.id=cid for share;
    if not found or jsonb_typeof(pool) is distinct from 'array' then
      raise exception 'Unknown worldcup' using errcode='23503';
    end if;
    select jsonb_object_agg(c->>'id',true) into valid_ids
      from jsonb_array_elements(pool) c where c->>'id' is not null;
    if exists(select 1 from inserted_stats s where s.cup_id=cid
              and (valid_ids ? s.candidate_id::text) is not true) then
      raise exception 'Candidate no longer available' using errcode='23503';
    end if;
  end loop;
  return null;
end $$;
revoke all on function public.check_winner_stats_batch_v1() from public, anon, authenticated;
create or replace trigger guard_worldcup_candidate_stats_insert
after insert on public.winner_stats referencing new table as inserted_stats
for each statement execute function public.check_winner_stats_batch_v1();
set local role anon;
do $test$
declare
 cid uuid:=(select id from public.worldcups where deleted_at is null and jsonb_array_length(data) between 8 and 64 limit 1);
 guest text:=case when auth.uid() is null then gen_random_uuid()::text end;
 entries jsonb;
 expected integer;
 champion uuid;
 t timestamptz;
 num integer;
begin
 if cid is null then return; end if;
 select jsonb_array_length(data),(data->0->>'id')::uuid into expected,champion from public.worldcups where id=cid;
 select jsonb_agg(jsonb_build_object('id',x->>'id','w',case when i=1 then 3 when i=2 then 2 when i in(3,4) then 1 else 0 end,'m',case when i<=2 then 3 when i<=4 then 2 else 1 end)) into entries
 from public.worldcups cross join lateral jsonb_array_elements(data) with ordinality a(x,i)
 where id=cid and i<=8;
 begin
  t:=clock_timestamp();
  num:=public.save_worldcup_result_v1(cid,champion,guest,'en',entries);
  if num is distinct from expected then raise exception 'wrong row count % vs %',num,expected; end if;
  perform set_config('opg.test_ms',extract(milliseconds from clock_timestamp()-t)::text,true);
  perform public.save_worldcup_result_v1(cid,champion,guest,'en',entries);
  begin
    perform public.save_worldcup_result_v1(cid,champion,guest,'en',jsonb_set(entries,'{1,id}',to_jsonb(gen_random_uuid())));
    raise exception 'invalid candidate accepted';
  exception when foreign_key_violation then null;end;
  if (select count(*) from public.winner_logs where cup_id=cid and guest_id=guest and winner_id=champion)<>1 then raise exception 'bad logs';end if;
  if not (select count(*)=expected and sum(win_count)=1 and sum(total_games)=expected and sum(match_count)=14 and sum(match_wins)=7 from public.winner_stats where cup_id=cid and guest_id=guest) then raise exception 'bad totals';end if;
  begin
    insert into public.winner_stats(cup_id,candidate_id,guest_id) values(cid,gen_random_uuid(),guest);
    raise exception 'bad direct insert';
  exception when foreign_key_violation then null;end;
  raise exception 'discard probe' using errcode='ZX001';
 exception when sqlstate 'ZX001' then null;
 end;
 if guest is not null and exists(select 1 from public.winner_logs where cup_id=cid and guest_id=guest) then raise exception 'test leaked';end if;
end $test$;
reset role;
notify pgrst, 'reload schema';