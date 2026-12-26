CREATE OR REPLACE FUNCTION game_search_stats.rankings(p_language text)
 RETURNS TABLE(game text, query text, search_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with variants as (
    select case when grouping(s.game) = 1 then 'all' else s.game end as section,
           s.query as spelling, count(*) as hits, max(s.created_at) as latest
    from public.search_logs s
    where s.language = p_language and s.created_at >= now() - interval '30 days'
    group by grouping sets ((s.game, s.query), (s.query))
  ), keyed as (
    -- Only fold spacing in Korean text on Korean pages. Keep each original
    -- spelling in the log, including searches below the publication threshold.
    select *, case when p_language = 'ko' and spelling ~ '[가-힣]'
                   then regexp_replace(spelling, '[[:space:]]+', '', 'g')
                   else spelling end as term_key
    from variants
  ), counts as (
    select section,
           case when p_language = 'ko' and term_key = '나는솔로' then '나는 솔로'
                else (array_agg(spelling order by hits desc, latest desc, spelling))[1]
           end as term,
           sum(hits)::bigint as hits, max(latest) as latest
    from keyed
    group by section, term_key
    having sum(hits) >= 3
  ), ranked as (
    select *, row_number() over (partition by section order by hits desc, latest desc, term) as pos
    from counts where section in ('worldcup','quiz','tier','nine','random','all')
  )
  select section, term, hits from ranked where pos <= (case when section = 'all' then 20 else 14 end) order by section, pos;
$function$;
