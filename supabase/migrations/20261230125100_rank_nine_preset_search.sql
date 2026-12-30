-- Rank the complete match set before paging. Both the compact locale RPC
-- and the original candidate picker call search_top_nine_sources.
set local lock_timeout = '1s';
set local statement_timeout = '12s';

do $guard$
begin
  if md5(pg_get_functiondef('public.search_top_nine_sources(text,integer,boolean)'::regprocedure))
      <> '62812205a8b2026b77510a909b5edb3a' then
    raise exception 'Check the current preset search before updating it';
  end if;
end
$guard$;

create function public.opg_nine_ranked_sources(
  p_query text, p_offset integer, p_recommended boolean, p_category text
) returns jsonb language sql stable security invoker set search_path = ''
as $ranked$
  with matches as materialized (
    select w.id, w.created_at, t.sort_order, coalesce(t.enabled,false) as registered,
      public.game_title_rank(jsonb_build_array(w.title,w.title_translations,t.title_translations),p_query) as hit
    from public.worldcups w
    left join public.top_nine_templates t on t.source_worldcup_id=w.id and t.enabled
    left join public.top_nine_template_categories c on p_category is not null and c.source_worldcup_id=t.source_worldcup_id
    where w.deleted_at is null and btrim(coalesce(p_query,'')) <> ''
      and (t.enabled or (not p_recommended and p_category is null))
      and case when p_category is null then
        strpos(lower(concat_ws(' ',w.title,w.title_translations::text,t.title_translations::text)),lower(left(p_query,150)))>0
      else
        -- Saved category wins. Keep the same aliases as categoryGroups.js.
        p_category = coalesce(
          case when c.category='person' then 'celebrities' else c.category end,
          case replace(w.category,'-','_')
            when 'game' then 'games' when 'anime_manga' then 'anime' when 'movie_drama' then 'movies'
            when 'person' then 'celebrities' when 'korea' then 'celebrities'
            when 'animals_plants' then 'animals_plants'
            else case when w.category in ('games','books','anime','movies','sports','music','kpop','celebrities','brands')
              then w.category else 'other' end
          end)
      end
  ), views as (
    -- Same unit as the Popular tab. Mixed collages belong to no single preset.
    select b.source_worldcup_ids[1] as id, sum(b.view_count) as total
    from public.top_nine_public_boards b
    where cardinality(b.source_worldcup_ids)=1
      and exists (select 1 from matches where registered)
    group by 1
  ), plays as materialized (
    -- Do not count plays for template-only queries or a single unmatched source.
    select p.cup_id, p.play_count
    from public.get_worldcup_play_counts() p
    where exists (select 1 from matches where not registered offset 1)
  ), ranked as (
    select m.id, row_number() over (
      order by m.registered desc, m.hit desc,
        case when m.registered then coalesce(v.total,0) else coalesce(p.play_count,0) end desc,
        m.sort_order nulls last, m.created_at desc, m.id
    ) as pos
    from matches m
    left join views v on m.registered and v.id=m.id
    left join plays p on not m.registered and p.cup_id=m.id::text
    where p_category is null or m.hit>0
  ), page as (
    select * from ranked order by pos
    limit case when p_category is null then 30 else 31 end
    offset greatest(0,least(coalesce(p_offset,0),100000))
  )
  select coalesce(jsonb_agg(
    case when p_category is null then to_jsonb(card)
         else to_jsonb(card) || jsonb_build_object('original_language', w.original_language) end
    order by page.pos),'[]'::jsonb)
  from page
  join public.worldcups w on w.id=page.id
  left join public.top_nine_templates t on t.source_worldcup_id=w.id and t.enabled
  cross join lateral (
    select w.id,w.title,w.title_translations,w.category,
      coalesce(nullif(w.tier_preset_thumbnail_url,''),case when jsonb_typeof(w.data)='array' then w.data->0->>'image' end) as thumbnail,
      t.title_translations as top_nine_title_translations,t.topic,t.sort_order,t.enabled,
      coalesce(t.enabled,false) as recommended
  ) card
$ranked$;
revoke execute on function public.opg_nine_ranked_sources(text,integer,boolean,text) from public;
grant execute on function public.opg_nine_ranked_sources(text,integer,boolean,text) to anon,authenticated,service_role;

-- The empty recommendation feed keeps its original, inexpensive admin order.
create or replace function public.search_top_nine_sources(
  p_query text default '', p_offset integer default 0, p_recommended boolean default false
) returns jsonb language sql stable security invoker set search_path = ''
as $sources$
  select case when btrim(coalesce(p_query,'')) <> '' then
    public.opg_nine_ranked_sources(p_query,p_offset,p_recommended,null)
  else (
    select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
      select w.id,w.title,w.title_translations,w.category,
        coalesce(nullif(w.tier_preset_thumbnail_url,''),case when jsonb_typeof(w.data)='array' then w.data->0->>'image' end) as thumbnail,
        t.title_translations as top_nine_title_translations,t.topic,t.sort_order,t.enabled,
        coalesce(t.enabled,false) as recommended
      from public.worldcups w left join public.top_nine_templates t on t.source_worldcup_id=w.id and t.enabled
      where w.deleted_at is null and (not p_recommended or t.enabled)
      order by coalesce(t.enabled,false) desc,t.sort_order asc nulls last,w.created_at desc,w.id
      limit 30 offset greatest(0,least(coalesce(p_offset,0),100000))
    ) r
  ) end
$sources$;
notify pgrst, 'reload schema';
