-- Use the same public completions as the all-time chart. One scan for both windows.
create function public.get_worldcup_home_charts()
returns jsonb language sql stable security invoker set search_path = ''
as $$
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
    order by plays desc, cup_id limit 5
  ), rising as (
    select cup_id, recent, previous from counts
    where recent >= 2 and recent > previous
    order by recent - previous desc, recent desc, cup_id limit 5
  )
  select jsonb_build_object(
    'last24h', coalesce((select jsonb_agg(t order by plays desc,cup_id) from last24h t),'[]'::jsonb),
    'rising', coalesce((select jsonb_agg(r order by recent-previous desc,recent desc,cup_id) from rising r),'[]'::jsonb)
  )
$$;
revoke execute on function public.get_worldcup_home_charts() from public;
grant execute on function public.get_worldcup_home_charts() to anon, authenticated, service_role;
