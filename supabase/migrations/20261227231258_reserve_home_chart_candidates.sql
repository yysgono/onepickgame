SET LOCAL lock_timeout = '700ms';
SET LOCAL statement_timeout = '10s';
-- Keep a small reserve for the home page filter. Both endpoints still return up to five cards per chart.
DO $check$
BEGIN
  IF md5(pg_get_functiondef('public.get_quiz_home_charts(text)'::regprocedure)) IS DISTINCT FROM '913f4e974d4a89eb0a969d59a04a26e1' THEN
    RAISE EXCEPTION 'Unexpected get_quiz_home_charts revision';
  END IF;
  IF md5(pg_get_functiondef('public.get_worldcup_home_charts()'::regprocedure)) IS DISTINCT FROM '52917a451eb058f5536ce02074ab475d' THEN
    RAISE EXCEPTION 'Unexpected get_worldcup_home_charts revision';
  END IF;
END $check$;
CREATE OR REPLACE FUNCTION public.get_quiz_home_charts(p_lang text)
 RETURNS TABLE(chart text, score bigint, id uuid, title text, title_translations jsonb, original_language text, source_worldcup_ids text[], thumbnail_url text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with eligible as materialized (
    select q.id, q.play_count from public.quizzes q
    where q.is_published and q.deleted_at is null
      and (q.original_language = p_lang or q.content_languages @> array[p_lang])
  ), counts as materialized (
    select a.quiz_id,
      count(*) filter (where a.created_at >= now() - interval '24 hours') as daily,
      count(*) filter (where a.created_at >= now() - interval '7 days') as recent,
      count(*) filter (where a.created_at < now() - interval '7 days') as previous
    from public.quiz_attempts a join eligible e on e.id = a.quiz_id
    where a.created_at >= now() - interval '14 days' and a.created_at < now()
      and a.answered_count > 0
    group by a.quiz_id
  ), ranked as (
    (select 'popular' as kind, e.id as quiz_id, e.play_count::bigint as points, 0::bigint as tie
      from eligible e where e.play_count > 0 order by points desc, e.id limit 10)
    union all
    (select 'last24h', c.quiz_id, c.daily, 0 from counts c where c.daily > 0
      order by c.daily desc, c.quiz_id limit 10)
    union all
    (select 'rising', c.quiz_id, c.recent-c.previous, c.recent from counts c
      where c.recent >= 2 and c.recent > c.previous
      order by c.recent-c.previous desc, c.recent desc, c.quiz_id limit 10)
  )
  select r.kind, r.points, q.id, q.title::text, q.title_translations,
         q.original_language::text, q.source_worldcup_ids, q.thumbnail_url::text
  from ranked r join public.quizzes q on q.id = r.quiz_id
  order by r.kind, r.points desc, r.tie desc, r.quiz_id
$function$;

CREATE OR REPLACE FUNCTION public.get_worldcup_home_charts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with counts as materialized (
    select l.cup_id,
      count(*) filter (where l.created_at >= now() - interval '24 hours') as plays,
      count(*) filter (where l.created_at >= now() - interval '7 days') as recent,
      count(*) filter (where l.created_at < now() - interval '7 days') as previous
    from public.winner_logs l
    join public.worldcups w on w.id = l.cup_id and w.deleted_at is null
    where l.created_at >= now() - interval '14 days' and l.created_at < now()
    group by l.cup_id
  ), last24h as (
    select cup_id, plays from counts where plays > 0
    order by plays desc, cup_id limit 10
  ), rising as (
    select cup_id, recent, previous from counts
    where recent >= 2 and recent > previous
    order by recent - previous desc, recent desc, cup_id limit 10
  )
  select jsonb_build_object(
    'last24h', coalesce((select jsonb_agg(t order by plays desc,cup_id) from last24h t),'[]'::jsonb),
    'rising', coalesce((select jsonb_agg(r order by recent-previous desc,recent desc,cup_id) from rising r),'[]'::jsonb)
  )
$function$;
