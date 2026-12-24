-- Only public, playable quizzes. Return aggregate counts, never individual results.
create function public.get_quiz_home_charts(p_lang text)
returns table (chart text, score bigint, id uuid, title text, title_translations jsonb,
               original_language text, source_worldcup_ids text[], thumbnail_url text)
language sql stable security invoker set search_path = ''
as $$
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
      from eligible e where e.play_count > 0 order by points desc, e.id limit 5)
    union all
    (select 'last24h', c.quiz_id, c.daily, 0 from counts c where c.daily > 0
      order by c.daily desc, c.quiz_id limit 5)
    union all
    (select 'rising', c.quiz_id, c.recent-c.previous, c.recent from counts c
      where c.recent >= 2 and c.recent > c.previous
      order by c.recent-c.previous desc, c.recent desc, c.quiz_id limit 5)
  )
  select r.kind, r.points, q.id, q.title::text, q.title_translations,
         q.original_language::text, q.source_worldcup_ids, q.thumbnail_url::text
  from ranked r join public.quizzes q on q.id = r.quiz_id
  order by r.kind, r.points desc, r.tie desc, r.quiz_id
$$;
revoke execute on function public.get_quiz_home_charts(text) from public;
grant execute on function public.get_quiz_home_charts(text) to anon, authenticated, service_role;
