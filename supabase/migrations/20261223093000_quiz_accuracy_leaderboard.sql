create or replace function public.quiz_accuracy_leaderboard(p_quiz_id uuid)
returns table (place bigint, accuracy integer, participants bigint)
language sql stable security invoker set search_path = ''
as $$
  with best as (
    select max(round(100.0 * a.correct_count / nullif(a.answered_count, 0)))::integer as rate
    from public.quiz_attempts a
    join public.quizzes q on q.id = a.quiz_id
    where a.quiz_id = p_quiz_id and q.is_published and q.deleted_at is null
      and a.answered_count > 0 and a.correct_count between 0 and a.answered_count
    group by coalesce(nullif(a.participant_id, ''), 'attempt:' || a.id::text)
  ), totals as (
    select rate, count(*) as players from best group by rate
  )
  select (1 + coalesce(sum(players) over (
    order by rate desc rows between unbounded preceding and 1 preceding
  ), 0))::bigint, rate, players
  from totals order by rate desc;
$$;
revoke all on function public.quiz_accuracy_leaderboard(uuid) from public;
grant execute on function public.quiz_accuracy_leaderboard(uuid) to anon, authenticated;
