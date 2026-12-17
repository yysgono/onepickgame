-- Rolling seven days vs the preceding seven days. Share only public cup totals.
create function public.get_worldcup_weekly_risers()
returns table (cup_id uuid, recent bigint, previous bigint)
language sql stable security invoker set search_path = ''
as $$
  with counts as (
    select l.cup_id,
      count(*) filter (where l.created_at >= now() - interval '7 days') as recent,
      count(*) filter (where l.created_at < now() - interval '7 days') as previous
    from public.winner_logs l
    join public.worldcups w on w.id = l.cup_id and w.deleted_at is null
    where l.created_at >= now() - interval '14 days' and l.created_at < now()
    group by l.cup_id
  )
  select c.cup_id, c.recent, c.previous from counts c
  where c.recent >= 2 and c.recent > c.previous
  order by c.recent - c.previous desc, c.recent desc, c.cup_id
  limit 5
$$;
revoke execute on function public.get_worldcup_weekly_risers() from public;
grant execute on function public.get_worldcup_weekly_risers() to anon, authenticated, service_role;
