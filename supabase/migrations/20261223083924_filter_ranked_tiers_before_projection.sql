-- Apply candidate and source filters before PostgREST projects the small card fields.
create or replace function public.title_ranked_tiers(p_term text,p_sort text)
returns setof public.tier_list_home_cards language sql stable security invoker as $$
  with term as (select public.tier_search_normalize(p_term) as q),
  sources as materialized (
    select w.id from public.worldcups w, term
    where w.deleted_at is null and strpos(public.tier_search_compact(w),term.q)>0
  )
  select t.* from public.tier_list_home_cards t cross join term
  where strpos(public.tier_search_compact(t),term.q)>0
     or t.source_worldcup_id in (select id from sources)
     or strpos(lower(coalesce(t.tier_labels->>'_tags','')),lower(normalize(p_term,NFKC)))>0
  order by strpos(public.tier_search_normalize(concat_ws(E'\x1f',t.title,
      public.tier_search_translation_values(t.title_translations),
      public.tier_search_translation_values(t.tier_labels->'_titleTranslations'))),term.q)>0 desc,
    case when p_sort='popular' then t.like_count end desc,
    case when p_sort='popular' then t.view_count end desc,
    case when p_sort='mostCreated' then t.clone_count end desc,
    t.created_at desc,t.id;
$$;
