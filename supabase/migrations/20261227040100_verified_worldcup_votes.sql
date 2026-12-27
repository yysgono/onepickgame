set local lock_timeout = '1500ms';
-- Keep the email lookup private. Select the entire latest ballot, not the
-- best result per candidate, and do this before filtering by date.
create function opg_internal.verified_worldcup_voters(cup uuid)
returns setof uuid rows 12 language sql stable security definer
set search_path = pg_catalog as $fn$
  select distinct on (lower(btrim(u.email))) l.user_id
  from public.winner_logs l
  join auth.users u on u.id=l.user_id
  where l.cup_id=cup and l.user_id is not null
    and exists (select from public.worldcups c where c.id=cup and c.deleted_at is null)
    and u.deleted_at is null and u.email_confirmed_at is not null
    and nullif(btrim(u.email),'') is not null
  order by lower(btrim(u.email)), l.created_at desc nulls last, l.id desc
$fn$;
revoke all on function opg_internal.verified_worldcup_voters(uuid) from public;
grant execute on function opg_internal.verified_worldcup_voters(uuid) to anon, authenticated, service_role;

-- Preserve invoker RLS, response fields, date boundaries and overall totals.
-- Resolve the helper at definition time without granting private schema usage.
create or replace function public.get_winner_stats(
  p_cup_id uuid, p_from timestamptz default null, p_to timestamptz default null
) returns table(candidate_id uuid, name text, image text, win_count bigint, match_wins bigint,
  match_count bigint, total_games bigint, user_win_count bigint, user_match_wins bigint,
  user_match_count bigint, user_total_games bigint)
language sql stable security invoker set search_path = pg_catalog begin atomic
  select s.candidate_id, max(s.name)::text, max(s.image)::text,
     coalesce(sum(s.win_count),0), coalesce(sum(s.match_wins),0),
     coalesce(sum(s.match_count),0), coalesce(sum(s.total_games),0),
     coalesce(sum(s.win_count) filter(where v.uid is not null),0),
     coalesce(sum(s.match_wins) filter(where v.uid is not null),0),
     coalesce(sum(s.match_count) filter(where v.uid is not null),0),
     coalesce(sum(s.total_games) filter(where v.uid is not null),0)
  from public.winner_stats s
  left join opg_internal.verified_worldcup_voters(p_cup_id) v(uid) on v.uid=s.user_id
  where s.cup_id=p_cup_id
    and (p_from is null or s.created_at>=p_from) and (p_to is null or s.created_at<=p_to)
  group by s.candidate_id;
end;
