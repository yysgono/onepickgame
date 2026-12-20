-- Only the service route reads the moderator's memo. No Auth ban or profile change.
set local lock_timeout = '3s';
create table public.creator_posting_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  moderator_id uuid not null,
  cup_id uuid not null,
  nickname text not null,
  memo text not null check (length(btrim(memo)) between 1 and 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null check (expires_at > created_at)
);
alter table public.creator_posting_limits enable row level security;
revoke all on public.creator_posting_limits from public, anon, authenticated, service_role;
grant select,insert on public.creator_posting_limits to service_role;
create index creator_limit_active on public.creator_posting_limits(user_id,expires_at desc);
create index creator_limit_history on public.creator_posting_limits(moderator_id,created_at desc);

create schema opg_moderation;
revoke all on schema opg_moderation from public, anon, authenticated;
create function opg_moderation.can_post() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.creator_posting_limits
    where user_id = auth.uid() and expires_at > now())
$$;
revoke all on function opg_moderation.can_post() from public;
grant execute on function opg_moderation.can_post() to authenticated;
create policy creator_limit_upload on storage.objects as restrictive for insert to authenticated
  with check ((select opg_moderation.can_post()));
create policy creator_limit_replace on storage.objects as restrictive for update to authenticated
  using ((select opg_moderation.can_post())) with check ((select opg_moderation.can_post()));

-- Guard public writes including security-definer publishing RPCs. Stats-only updates
-- (views, completions, likes) and profile/withdrawal operations stay independent.
create function opg_moderation.check_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not opg_moderation.can_post() then
    raise exception 'POSTING_RESTRICTED' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function opg_moderation.check_post() from public, anon, authenticated;
do $guards$
declare spec record;
begin
  for spec in select * from (values
    ('worldcups','title,description,data,title_translations,description_translations,category,tags,original_language,deleted_at'),
    ('quizzes','title,description,thumbnail_url,title_translations,description_translations,category,is_published,content_languages,deleted_at'),
    ('quiz_questions',''),
    ('tier_lists','title,description,candidates,tiers,tier_labels,title_translations,description_translations,category,thumbnail_url,deleted_at'),
    ('top_nine_public_boards','title,slots,design,category,show_names,show_ranks,source_worldcup_ids,title_is_custom'),
    ('top_nine_shared_links',''),
    ('random_pick_templates',''),
    ('community_posts','title,body,body_html'),
    ('blog_posts',''),
    ('community_comments','body'),
    ('comments','content,nickname'),
    ('quiz_comments','content,nickname'),
    ('tier_list_comments','content,nickname'),
    ('top_nine_comments','content,nickname'),
    ('match_suggestions','content'),
    ('site_suggestions','title,body')
  ) as rules(tbl,cols) loop
    execute format('create trigger creator_posting_limit before insert or update%s on public.%I for each row execute function opg_moderation.check_post()',
      case when spec.cols='' then '' else ' of '||spec.cols end, spec.tbl);
  end loop;
end $guards$;
