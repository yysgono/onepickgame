-- Score literal words before substrings and secondary-field matches, before LIMIT.
create or replace function public.game_title_rank(labels jsonb, term text)
returns integer language plpgsql immutable parallel safe
set search_path = pg_catalog, public as $rank$
declare
  needle text := btrim(regexp_replace(lower(normalize(coalesce(term,''), NFKC) collate "und-x-icu"), '[[:space:]​]+', ' ', 'g'));
  label text;
  remaining text;
  pos integer;
  last_pos integer;
  at_start boolean;
  best integer := 0;
begin
  if needle = '' then return 0; end if;
  for label in select distinct value #>> '{}' from jsonb_path_query(labels, 'strict $.** ? (@.type() == "string")') value loop
    remaining := lower(normalize(label, NFKC) collate "und-x-icu");
    remaining := regexp_replace(remaining collate "und-x-icu", '[[:space:]​]+', ' ', 'g');
    pos := strpos(remaining, needle);
    if pos = 0 then
      if best=0 and strpos(replace(remaining,' ',''),replace(needle,' ',''))>0 then best:=1; end if;
      continue;
    end if;
    best := 1;
    at_start := true;
    while pos > 0 loop
      last_pos := pos + length(needle);
      if ((pos=1 and at_start) or substr(remaining,pos-1,1) collate "und-x-icu" ~ '[[:space:][:punct:]]')
         and (last_pos>length(remaining) or substr(remaining,last_pos,1) collate "und-x-icu" ~ '[[:space:][:punct:]]') then
        return 2;
      end if;
      -- Keep one preceding character for the left-boundary test of later hits.
      remaining := substr(remaining,pos);
      at_start := false;
      pos := strpos(substr(remaining,2),needle);
      if pos>0 then pos:=pos+1; end if;
    end loop;
  end loop;
  return best;
end
$rank$;


CREATE OR REPLACE FUNCTION public.browse_random_pick_worldcups(p_search text DEFAULT ''::text, p_offset integer DEFAULT 0, p_category text DEFAULT ''::text, p_recommended boolean DEFAULT false)
 RETURNS TABLE(id uuid, title text, title_translations jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
 WITH plays AS MATERIALIZED (SELECT pc.cup_id::text AS cup_id,pc.play_count FROM public.get_worldcup_play_counts() pc)
 SELECT w.id,w.title::text,to_jsonb(w.title_translations) FROM public.worldcups w
 LEFT JOIN public.random_pick_recommendations r ON r.cup_id=w.id
 LEFT JOIN plays pc ON pc.cup_id=w.id::text
 WHERE w.deleted_at IS NULL AND coalesce(to_jsonb(w)->>'is_public','true')<>'false'
 AND coalesce(to_jsonb(w)->>'visibility','public') NOT IN ('private','unlisted')
 AND (CASE WHEN btrim(coalesce(p_search,''))<>'' THEN EXISTS(
 SELECT 1 FROM jsonb_path_query(jsonb_build_array(w.title,w.title_translations),'$.** ? (@.type() == "string")') val
 WHERE position(lower(left(btrim(p_search),100)) in lower(val #>> '{}'))>0)
 WHEN p_recommended THEN r.slot IS NOT NULL
 ELSE coalesce(p_category,'')='' OR coalesce(w.category,'etc')=p_category END)
 ORDER BY case when btrim(coalesce(p_search,''))<>'' then public.game_title_rank(jsonb_build_array(w.title,w.title_translations),p_search) end desc, CASE WHEN p_recommended AND btrim(coalesce(p_search,''))='' THEN r.slot END ASC, coalesce(pc.play_count,0) DESC,w.created_at DESC,w.id DESC
 LIMIT 13 OFFSET greatest(0,least(coalesce(p_offset,0),100000));
$function$
;

CREATE OR REPLACE FUNCTION public.get_worldcup_home_rows(p_requests jsonb, p_search text DEFAULT ''::text, p_creator text DEFAULT ''::text, p_include_activity boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_search text := lower(left(regexp_replace(btrim(coalesce(p_search,'')), '^#+', ''),50));
  v_result jsonb;
begin
  if jsonb_typeof(p_requests) is distinct from 'array' then raise exception 'Invalid home page request'; end if;
  if jsonb_array_length(p_requests) not between 1 and 13 then raise exception 'Invalid home page count'; end if;
  if exists(select 1 from jsonb_to_recordset(p_requests) r(key text, "offset" integer, "limit" integer, sort text)
    where r.key is null or r.key not in ('search','featured','korea','anime_manga','person','game','sports','music','movie_drama','food','travel','brands','etc','animals_plants')
      or (r.key='search' and v_search='') or r."offset" is null or r."offset" < 0 or r."limit" is null or r."limit" not between 1 and 40
      or coalesce(r.sort,'popular') not in ('popular','recent')) then raise exception 'Invalid home page range'; end if;
  if (select count(distinct value->>'key') from jsonb_array_elements(p_requests)) <> jsonb_array_length(p_requests) then
    raise exception 'Duplicate home rows'; end if;

  with plays as materialized (
    select cup_id::text as cup_id, play_count::bigint as play_count from public.get_worldcup_play_counts()
  ), filtered as materialized (
    select w.id,w.created_at,coalesce(w.category,'etc') as category,w.is_featured,w.featured_order,
      case when v_search <> '' then public.game_title_rank(jsonb_build_array(w.title,w.title_translations),v_search) else 0 end as title_hit,
      coalesce(p.play_count,0) as play_count
    from public.worldcups w left join plays p on p.cup_id = w.id::text
    where w.deleted_at is null
      and (coalesce(p_creator,'') = '' or coalesce(nullif(w.owner::text,''),w.creator::text,'') = p_creator)
      and (v_search = '' or exists (
        -- Search values, not JSON keys, in every title/description/candidate translation.
        select 1 from jsonb_path_query(
          jsonb_build_array(w.title,w.description,to_jsonb(w)->'desc',w.title_translations,w.description_translations,w.tags,
            (select jsonb_agg(jsonb_build_array(c->'name',c->'title',c->'name_translations',c->'title_translations'))
              from jsonb_array_elements(case when jsonb_typeof(w.data::jsonb)='array' then w.data::jsonb else '[]'::jsonb end) c)),
          '$.** ? (@.type() == "string")'
        ) text_value
        where position(v_search in lower(regexp_replace(btrim(text_value #>> '{}'), '^#+',''))) > 0
      ))
  ), counts as (
    select category as key,count(*)::integer as total from filtered group by category
    union all select 'search',count(*)::integer from filtered where v_search<>'' having v_search<>''
    union all select 'featured',count(*)::integer from filtered where is_featured is true
  ), requested as (
    select * from jsonb_to_recordset(p_requests) r(key text,"offset" integer,"limit" integer,sort text)
  ), results as (
    select r.key,jsonb_build_object(
      'offset',r."offset",'total',coalesce((select c.total from counts c where c.key=r.key),0),
      'items',coalesce((
        select jsonb_agg(item order by ordinal) from (
          select to_jsonb(w) || jsonb_build_object('play_count',page.play_count) as item,
            page.ordinal
          from (
            select f.*,row_number() over(order by
              case when v_search<>'' then f.title_hit end desc,
              case when r.key='featured' then coalesce(f.featured_order,999999) end asc,
              case when r.key<>'featured' and coalesce(r.sort,'popular')='popular' then f.play_count end desc,
              f.created_at desc,f.id desc) as ordinal from filtered f
            where r.key='search' or (r.key='featured' and f.is_featured is true) or (r.key<>'featured' and f.category=r.key)
            order by case when v_search<>'' then f.title_hit end desc,
              case when r.key='featured' then coalesce(f.featured_order,999999) end asc,
              case when r.key<>'featured' and coalesce(r.sort,'popular')='popular' then f.play_count end desc,
              f.created_at desc,f.id desc
            offset r."offset" limit r."limit"
          ) page join public.worldcups w on w.id=page.id
        ) items
      ),'[]'::jsonb)
    ) as value from requested r
  )
  select jsonb_build_object('rows',coalesce((select jsonb_object_agg(key,value) from results),'{}'::jsonb),
    'totals',coalesce((select jsonb_object_agg(key,total) from counts),'{}'::jsonb)) into v_result;

  if p_include_activity then
    v_result := v_result || jsonb_build_object('activity',jsonb_build_object(
      'created',coalesce((select jsonb_agg(item order by created_at desc,id desc) from (
        select w.id,w.created_at,jsonb_build_object('cup',jsonb_build_object('id',w.id,'title',w.title,
          'title_translations',w.title_translations),'time',w.created_at) item
        from public.worldcups w where w.deleted_at is null order by w.created_at desc,w.id desc limit 6
      ) recent),'[]'::jsonb),
      'played',coalesce((select jsonb_agg(item order by last_play desc,id desc) from (
        select w.id,max(l.created_at) last_play,jsonb_build_object('cup',jsonb_build_object('id',w.id,'title',w.title,
          'title_translations',w.title_translations),'time',max(l.created_at)) item
        from (select cup_id,created_at from public.winner_logs order by created_at desc limit 30) l
        join public.worldcups w on w.id::text=l.cup_id::text and w.deleted_at is null
        group by w.id order by max(l.created_at) desc,w.id desc limit 6
      ) recent),'[]'::jsonb)
    ));
  end if;
  return v_result;
end $function$
;

CREATE OR REPLACE FUNCTION public.search_top_nine_public_boards(p_query text DEFAULT ''::text, p_category text DEFAULT 'all'::text, p_sort text DEFAULT 'latest'::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE term text:=lower(left(btrim(coalesce(p_query,'')),100));result jsonb;
BEGIN
 IF p_offset<0 OR p_offset>1000000 OR p_sort NOT IN ('latest','popular') THEN RAISE EXCEPTION 'INVALID_SEARCH';END IF;
 WITH matched AS (
  SELECT b.*, public.game_title_rank(to_jsonb(b.title),term) as title_hit FROM public.top_nine_public_boards b
  WHERE (to_jsonb(b)->>'deleted_at') IS NULL AND coalesce(to_jsonb(b)->>'unlisted','false')<>'true'
   AND (coalesce(p_category,'all')='all' OR b.category=p_category)
   AND (term='' OR EXISTS(
    SELECT 1 FROM jsonb_path_query(jsonb_build_array(b.title,b.guest_nickname,
     (SELECT jsonb_agg(jsonb_build_array(slot->'name',slot->'name_translations',slot->'title'))
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(to_jsonb(b.slots))='array' THEN to_jsonb(b.slots) ELSE '[]'::jsonb END) slot)),
     '$.** ? (@.type() == "string")') value WHERE position(term in lower(value #>> '{}'))>0
   ) OR EXISTS(
    SELECT 1 FROM public.worldcups w LEFT JOIN public.top_nine_templates t ON t.source_worldcup_id=w.id
    WHERE w.deleted_at IS NULL
     AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(to_jsonb(b)->'source_worldcup_ids')='array' THEN to_jsonb(b)->'source_worldcup_ids' ELSE '[]'::jsonb END) source WHERE source.value=w.id::text)
     AND EXISTS(SELECT 1 FROM jsonb_path_query(jsonb_build_array(w.title,w.title_translations,t.title_translations),'$.** ? (@.type() == "string")') value WHERE position(term in lower(value #>> '{}'))>0)
   ))
 ), page AS (
  SELECT b.*,row_number() OVER(ORDER BY b.title_hit DESC, CASE WHEN p_sort='popular' THEN coalesce(b.view_count,0) END DESC,b.created_at DESC,b.id) ordinal
  FROM matched b ORDER BY b.title_hit DESC, CASE WHEN p_sort='popular' THEN coalesce(b.view_count,0) END DESC,b.created_at DESC,b.id OFFSET p_offset LIMIT 12
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'slots',slots,'show_names',show_names,'show_ranks',show_ranks,'created_at',created_at,'author_id',author_id,'guest_nickname',guest_nickname,'source_worldcup_ids',source_worldcup_ids,'category',category,'view_count',view_count) ORDER BY ordinal),'[]') INTO result FROM page;
 RETURN result;
END $function$
;

CREATE OR REPLACE FUNCTION public.search_top_nine_sources(p_query text DEFAULT ''::text, p_offset integer DEFAULT 0, p_recommended boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) FROM (
 SELECT w.id,w.title,w.title_translations,w.category,
 coalesce(nullif(w.tier_preset_thumbnail_url,''),case when jsonb_typeof(w.data)='array' then w.data->0->>'image' else null end) AS thumbnail,
 t.title_translations AS top_nine_title_translations,t.topic,t.sort_order,t.enabled,
 coalesce(t.enabled,false) AS recommended
 FROM public.worldcups w LEFT JOIN public.top_nine_templates t ON t.source_worldcup_id=w.id AND t.enabled
 WHERE w.deleted_at IS NULL AND (NOT p_recommended OR t.enabled)
 AND (coalesce(p_query,'')='' OR strpos(lower(concat_ws(' ',w.title,w.title_translations::text,t.title_translations::text)),lower(left(p_query,150)))>0)
 ORDER BY case when coalesce(p_query,'')<>'' then public.game_title_rank(jsonb_build_array(w.title,w.title_translations,t.title_translations),p_query) end desc, coalesce(t.enabled,false) DESC,t.sort_order ASC NULLS LAST,w.created_at DESC,w.id
 LIMIT 30 OFFSET greatest(0,least(coalesce(p_offset,0),100000))
 ) r;
$function$
;

CREATE OR REPLACE FUNCTION public.title_ranked_quizzes(p_term text, p_sort text)
 RETURNS SETOF quizzes
 LANGUAGE sql
 STABLE
AS $function$
  select q.* from public.quizzes q where q.deleted_at is null and q.is_published
  order by public.game_title_rank(jsonb_build_array(q.title,q.title_translations),p_term) desc,
    case when p_sort <> 'latest' then q.play_count end desc,
    case when p_sort = 'latest' then q.created_at end desc, q.id;
$function$
;

CREATE OR REPLACE FUNCTION public.title_ranked_tier_sources(p_term text)
 RETURNS SETOF worldcups
 LANGUAGE sql
 STABLE
AS $function$
  select w.* from public.worldcups w where w.deleted_at is null and strpos(public.tier_search_compact(w),public.tier_search_normalize(p_term))>0
  order by public.game_title_rank(jsonb_build_array(w.title,w.title_translations,w.tier_preset_title_translations),p_term) desc,w.id;
$function$
;

CREATE OR REPLACE FUNCTION public.title_ranked_tiers(p_term text, p_sort text)
 RETURNS SETOF tier_list_home_cards
 LANGUAGE sql
 STABLE
AS $function$
  with term as (select public.tier_search_normalize(p_term) as q),
  sources as materialized (
    select w.id from public.worldcups w, term
    where w.deleted_at is null and strpos(public.tier_search_compact(w),term.q)>0
  )
  select t.* from public.tier_list_home_cards t cross join term
  where strpos(public.tier_search_compact(t),term.q)>0
     or t.source_worldcup_id in (select id from sources)
     or strpos(lower(coalesce(t.tier_labels->>'_tags','')),lower(normalize(p_term,NFKC)))>0
  order by public.game_title_rank(jsonb_build_array(t.title,t.title_translations,t.tier_labels->'_titleTranslations'),p_term) desc,
    case when p_sort='popular' then t.like_count end desc,
    case when p_sort='popular' then t.view_count end desc,
    case when p_sort='mostCreated' then t.clone_count end desc,
    t.created_at desc,t.id;
$function$
;

create function public.title_ranked_nine_category_cards(p_term text)
returns setof public.top_nine_category_cards language sql stable security invoker as $$
  select t.* from public.top_nine_category_cards t
  cross join lateral (select public.game_title_rank(
    jsonb_build_array(t.title,t.title_translations,t.top_nine_title_translations),p_term) as rank) hit
  where hit.rank>0
  order by hit.rank desc,t.sort_order asc nulls last,t.id;
$$;
revoke all on function public.title_ranked_nine_category_cards(text) from public;
grant execute on function public.title_ranked_nine_category_cards(text) to anon,authenticated,service_role;
