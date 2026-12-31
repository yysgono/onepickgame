set local lock_timeout = '1500ms';

-- A single scalar avoids the PostgREST table row cap. Keep the existing
-- verified-voter logic, time boundaries, caller privileges and RLS intact.
create function public.opg_worldcup_stats_compact_v1(
  p_cup_id uuid, p_from timestamptz default null, p_to timestamptz default null
) returns jsonb
language sql stable security invoker set search_path = pg_catalog
begin atomic
  select coalesce(jsonb_agg(jsonb_build_array(
    s.candidate_id, s.win_count, s.match_wins, s.match_count, s.total_games,
    s.user_win_count, s.user_match_wins, s.user_match_count, s.user_total_games
  ) order by s.candidate_id), '[]'::jsonb)
  from public.get_winner_stats(p_cup_id, p_from, p_to) s;
end;

revoke all on function public.opg_worldcup_stats_compact_v1(uuid,timestamptz,timestamptz) from public;
grant execute on function public.opg_worldcup_stats_compact_v1(uuid,timestamptz,timestamptz) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
