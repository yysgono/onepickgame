CREATE OR REPLACE FUNCTION game_search_stats.rankings(p_language text)
 RETURNS TABLE(game text, query text, search_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with counts as (
    select case when grouping(s.game) = 1 then 'all' else s.game end as section,
           s.query as term, count(*) as hits, max(s.created_at) as latest
    from public.search_logs s
    where s.language = p_language and s.created_at >= now() - interval '30 days'
    group by grouping sets ((s.game, s.query), (s.query))
    having count(*) >= 3
  ), ranked as (
    select *, row_number() over (partition by section order by hits desc, latest desc, term) as pos
    from counts where section in ('worldcup','quiz','tier','nine','random','all')
  )
  select section, term, hits from ranked where pos <= (case when section = 'all' then 20 else 14 end) order by section, pos;
$function$;
