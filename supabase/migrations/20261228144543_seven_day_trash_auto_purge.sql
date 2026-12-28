-- No backfill. The queue contains only new trips to the trash, never older entries.
create schema if not exists opg_trash;
revoke all on schema opg_trash from public, anon, authenticated;

create table if not exists opg_trash.pending (
  kind text not null check (kind in ('worldcup','tier-list','quiz')),
  content_id uuid not null,
  trashed_at timestamptz not null,
  due_at timestamptz not null check (due_at = trashed_at + interval '168 hours'),
  retry_at timestamptz,
  primary key (kind, content_id)
);
create index if not exists pending_due_idx on opg_trash.pending (due_at);
alter table opg_trash.pending enable row level security;
revoke all on opg_trash.pending from public, anon, authenticated;

-- Keep publisher/owner/guest checks and the existing return value.
CREATE OR REPLACE FUNCTION public.trash_site_content(p_kind text, p_id uuid, p_password text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare tab text; item jsonb; member_owner boolean:=false; hash text; crypt_schema text; valid_password boolean:=false; deadline timestamptz;
begin
 tab:=case p_kind when 'worldcup' then 'worldcups' when 'tier-list' then 'tier_lists' when 'quiz' then 'quizzes' end;
 if tab is null or p_id is null then raise exception 'Invalid content';end if;
 execute format('select to_jsonb(t) from public.%I t where id=$1 for update',tab) into item using p_id;
 if item is null then raise exception 'Content not found';end if;
 if p_kind='worldcup' then
  member_owner:=auth.uid() is not null and exists(select 1 from unnest(array[item->>'owner',item->>'creator',item->>'creator_id']) v where v=auth.uid()::text or (coalesce(auth.jwt()->>'email','')<>'' and v=auth.jwt()->>'email'));
 else member_owner:=auth.uid() is not null and item->>'user_id'=auth.uid()::text;
 end if;
 if not coalesce(public.can_publish_site_content(),false) and not coalesce(member_owner,false)
    and not (p_kind='quiz' and coalesce(public.account_site_admin(),false)) then
  if p_kind='tier-list' and item->>'user_id' is null and p_password is not null and to_regclass('public.tier_list_guest_auth') is not null then
   execute 'select password_hash from public.tier_list_guest_auth where tier_list_id=$1' into hash using p_id;
   select n.nspname into crypt_schema from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto';
   if hash is not null and crypt_schema is not null then execute format('select %I.crypt($1,$2)=$2',crypt_schema) into valid_password using p_password,hash;end if;
  end if;
  if not coalesce(valid_password,false) then raise exception 'Not authorized';end if;
 end if;
 if item->>'deleted_at' is not null then return jsonb_build_object('id',p_id,'deleted_at',item->'deleted_at','trash_expires_at',item->'trash_expires_at');end if;
 perform public.retain_site_trash_media(p_kind,p_id);
 deadline:=now()+interval '168 hours';
 perform set_config('onepick.trash_action','trash',true);
 execute format('update public.%I set deleted_at=now(),deleted_by=auth.uid(),trash_expires_at=$2 where id=$1',tab) using p_id,deadline;
 perform set_config('onepick.trash_action','',true);
 insert into public.site_content_trash_events(kind,content_id,action,actor_id) values(p_kind,p_id,'trash',auth.uid());
 return jsonb_build_object('id',p_id,'deleted_at',now(),'trash_expires_at',deadline);
end $function$;

-- Only the trusted trash transition can enqueue a record. Restoring cancels
-- that exact deletion. Changing dates during maintenance never opts old rows in.
create or replace function public.guard_content_trash()
returns trigger language plpgsql set search_path = public, pg_temp
as $guard$
declare
  action text := coalesce(current_setting('onepick.trash_action',true),'');
  trusted boolean;
  item_kind text := case tg_table_name when 'worldcups' then 'worldcup'
                         when 'tier_lists' then 'tier-list' when 'quizzes' then 'quiz' end;
begin
  select current_user = pg_get_userbyid(proowner) into trusted
  from pg_proc where oid = 'public.trash_site_content(text,uuid,text)'::regprocedure;
  if tg_op='DELETE' then
    if trusted is not true or action<>'purge' or
       coalesce(current_setting('onepick.trash_target',true),'') <> tg_table_name||':'||old.id::text then
      raise exception 'Use the trash feature; cascading deletion of another game is disabled';
    end if;
    if old.deleted_at is null or old.trash_expires_at is null or old.trash_expires_at>now() then
      raise exception 'Trash retention period has not ended';
    end if;
    delete from opg_trash.pending where kind=item_kind and content_id=old.id;
    return old;
  end if;
  if tg_op='INSERT' then
    if (new.deleted_at is not null or new.deleted_by is not null or new.trash_expires_at is not null)
       and not (trusted is true and action='migrate') then
      raise exception 'Invalid initial trash state';
    end if;
    return new;
  end if;
  if old.deleted_at is not null or old.deleted_at is distinct from new.deleted_at
     or old.trash_expires_at is distinct from new.trash_expires_at
     or old.deleted_by is distinct from new.deleted_by then
    if trusted is not true or action not in ('trash','restore','purge','migrate') then
      raise exception 'Use the trash or restore feature; trashed content cannot be edited';
    end if;
    if old.deleted_at is null and new.deleted_at is not null and action='trash' then
      new.trash_expires_at := new.deleted_at + interval '168 hours';
      insert into opg_trash.pending(kind,content_id,trashed_at,due_at)
      values(item_kind,new.id,new.deleted_at,new.trash_expires_at);
    elsif new.deleted_at is null or old.deleted_at is distinct from new.deleted_at
          or old.trash_expires_at is distinct from new.trash_expires_at then
      delete from opg_trash.pending where kind=item_kind and content_id=old.id;
    end if;
  end if;
  return new;
end $guard$;

-- The admin can distinguish the original manual-only entries from scheduled ones.
CREATE OR REPLACE FUNCTION public.list_site_trash(p_kind text DEFAULT 'all'::text, p_offset integer DEFAULT 0, p_search text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$declare result jsonb;begin
 if not coalesce(public.can_publish_site_content(),false) then raise exception 'Publisher access required';end if;
 if p_kind not in ('all','worldcup','tier-list','quiz') or p_offset<0 then raise exception 'Invalid page';end if;
 with all_rows as (
  select 'worldcup'::text kind,w.id,w.title,w.title_translations title_translations,w.deleted_at,w.trash_expires_at,w.deleted_by from public.worldcups w where w.deleted_at is not null
  union all select 'tier-list',t.id,t.title,t.title_translations,t.deleted_at,t.trash_expires_at,t.deleted_by from public.tier_lists t where t.deleted_at is not null
  union all select 'quiz',q.id,q.title,q.title_translations,q.deleted_at,q.trash_expires_at,q.deleted_by from public.quizzes q where q.deleted_at is not null
 ), page as materialized (
  select * from all_rows where (p_kind='all' or kind=p_kind) and (btrim(coalesce(p_search,''))='' or position(lower(left(p_search,100)) in lower(coalesce(title,'')||' '||id::text||' '||coalesce(title_translations::text,'')))>0)
  order by deleted_at desc,kind,id desc offset p_offset limit 21
 ), visible as(select * from page order by deleted_at desc,kind,id desc limit 20)
 select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(v)||jsonb_build_object(
    'auto_purge', exists(select 1 from opg_trash.pending a
                         where a.kind=v.kind and a.content_id=v.id
                           and a.trashed_at=v.deleted_at and a.due_at=v.trash_expires_at),
    'can_purge',v.trash_expires_at is not null and v.trash_expires_at<=now()) order by deleted_at desc,kind,id desc) from visible v),'[]'::jsonb),'has_more',(select count(*)>20 from page)) into result;
 return result;end $function$;

-- Security invoker only. Both paths use the same locked, guarded deletion.
-- Files can be shared across different games. Release the protection record
-- exactly as in the original purge RPC, never delete Storage objects via SQL.
create or replace function opg_trash.purge_one(
  p_kind text, p_id uuid, p_queued_at timestamptz default null
) returns boolean language plpgsql security invoker set search_path = pg_catalog, pg_temp
as $purge$
declare
  tab text := case p_kind when 'worldcup' then 'worldcups'
               when 'tier-list' then 'tier_lists' when 'quiz' then 'quizzes' end;
  trashed timestamptz;
  expires timestamptz;
  affected integer;
begin
  if tab is null or p_id is null then raise exception 'Invalid content'; end if;
  execute format('select deleted_at, trash_expires_at from public.%I where id=$1 for update%s',
                 tab,case when p_queued_at is null then '' else ' skip locked' end)
    into trashed,expires using p_id;
  if p_queued_at is not null then
    if trashed is distinct from p_queued_at
       or expires is distinct from p_queued_at + interval '168 hours'
       or not exists(select 1 from opg_trash.pending a where a.kind=p_kind
                     and a.content_id=p_id and a.trashed_at=p_queued_at
                     and a.due_at=expires and a.due_at<=now()) then
      return false;
    end if;
  end if;
  if trashed is null then raise exception 'Trashed content not found'; end if;
  if expires is null or expires>now() then raise exception 'Trash retention period has not ended'; end if;
  perform set_config('onepick.trash_action','purge',true);
  perform set_config('onepick.trash_target',tab||':'||p_id::text,true);
  if p_kind='worldcup' then
    delete from public.fixed_worldcups where worldcup_id=p_id;
    delete from public.worldcup_head_to_head where cup_id=p_id::text;
  end if;
  execute format('delete from public.%I where id=$1 and deleted_at=$2 and trash_expires_at=$3',tab)
    using p_id,trashed,expires;
  get diagnostics affected = row_count;
  if affected<>1 then raise exception 'Trash entry changed'; end if;
  perform set_config('onepick.trash_target','',true);
  perform set_config('onepick.trash_action','',true);
  delete from public.site_trash_media where kind=p_kind and content_id=p_id;
  insert into public.site_content_trash_events(kind,content_id,action,actor_id)
  values(p_kind,p_id,'purge',case when p_queued_at is null then auth.uid() end);
  return true;
end $purge$;
revoke all on function opg_trash.purge_one(text,uuid,timestamptz) from public,anon,authenticated;

create or replace function public.purge_site_content(p_kind text,p_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog, pg_temp
as $rpc$
begin
  if not coalesce(public.can_publish_site_content(),false) then
    raise exception 'Publisher access required';
  end if;
  perform opg_trash.purge_one(p_kind,p_id);
end $rpc$;

create or replace function opg_trash.purge_due()
returns integer language plpgsql security invoker set search_path=pg_catalog, pg_temp
as $run$
declare
  r record;
  removed int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('opg_trash.purge_due',0)) then return 0; end if;
  for r in select kind,content_id,trashed_at from opg_trash.pending
           where due_at<=now() and (retry_at is null or retry_at<=now())
           order by due_at,kind,content_id limit 100 loop
    begin
      if opg_trash.purge_one(r.kind,r.content_id,r.trashed_at) then
        removed:=removed+1;
      end if;
    exception when others then
      -- One blocked item must not roll back independent purges.
      update opg_trash.pending set retry_at=now()+interval '15 minutes'
      where kind=r.kind and content_id=r.content_id and trashed_at=r.trashed_at;
      raise warning 'Trash purge failed for % % (SQLSTATE %)',r.kind,r.content_id,sqlstate;
    end;
  end loop;
  return removed;
end $run$;
revoke all on function opg_trash.purge_due() from public, anon, authenticated;

-- Scheduling is installed in the same transaction as the new deadlines.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('onepick-trash-purge-7d','*/5 * * * *','select opg_trash.purge_due()');
