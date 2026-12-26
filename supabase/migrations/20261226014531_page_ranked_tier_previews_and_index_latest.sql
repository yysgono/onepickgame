set local lock_timeout='700ms';
create index if not exists tier_lists_latest_public_idx on public.tier_lists(created_at desc nulls last,id desc) where deleted_at is null;
-- Apply filters and pagination before projecting any JSON preview. Same RLS as the original search.
create function public.tier_search_page_v1(
  p_term text, p_sort text, p_start integer, p_category text, p_owner uuid,
  p_source uuid, p_preset text, p_tag text
) returns setof public.tier_list_home_cards
language sql stable security invoker set search_path = '' as $body$
  with page as materialized (
    select ranked.id, row_number() over () as pos
    from (
      select r.id
      from public.title_ranked_tiers(p_term,p_sort) r
      where (p_category is null or r.category=p_category)
        and (p_owner is null or r.user_id=p_owner)
        and (p_source is null or r.source_worldcup_id=p_source)
        and (p_preset is null or r.tier_labels->>'_sourcePresetName'=p_preset)
        and (p_tag is null or r.tier_labels @> jsonb_build_object('_tags',jsonb_build_array(p_tag)))
      limit 9 offset greatest(0,p_start)
    ) ranked
  )
  select c.* from page join public.tier_list_home_cards c on c.id=page.id
  order by page.pos;
$body$;
revoke all on function public.tier_search_page_v1(text,text,integer,text,uuid,uuid,text,text) from public;
grant execute on function public.tier_search_page_v1(text,text,integer,text,uuid,uuid,text,text) to anon,authenticated,service_role;
notify pgrst,'reload schema';
