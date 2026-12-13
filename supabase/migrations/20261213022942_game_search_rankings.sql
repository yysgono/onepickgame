-- Legacy rows have no reliable game attribution. They contribute to the site list only.
set local lock_timeout = '2s';
alter table public.search_logs add column if not exists game text;

-- Only validated anonymous search terms and aggregated rankings cross the API boundary.
create schema if not exists game_search_stats;
grant usage on schema game_search_stats to anon, authenticated, service_role;

create or replace function game_search_stats.record_term(p_query text, p_language text, p_game text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  term text := lower(trim(regexp_replace(p_query, '[[:space:]]+', ' ', 'g')));
begin
  if p_game is null or p_game not in ('worldcup','quiz','tier','nine','random','home')
     or p_language is null or p_language not in (
       'en','ko','ja','zh','es','fr','vi','de','ru','id','pt','hi','tr','th','ar','bn','it','pl','nl','cs'
     )
     or term is null or char_length(term) not between 1 and 32
     or term ~ '[[:cntrl:]@<>/=?]' or term !~ '[^0-9[:space:]]'
     or char_length(regexp_replace(term, '[^0-9]', '', 'g')) > 5
  then
    return;
  end if;
  insert into public.search_logs (query, language, game) values (term, p_language, p_game);
end;
$$;

create or replace function game_search_stats.rankings(p_language text)
returns table(game text, query text, search_count bigint)
language sql stable security definer set search_path = '' as $$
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
  select section, term, hits from ranked where pos <= 10 order by section, pos;
$$;

create or replace function public.record_game_search(p_query text, p_language text, p_game text)
returns void language sql security invoker set search_path = '' as $$
  select game_search_stats.record_term(p_query, p_language, p_game);
$$;
create or replace function public.get_game_searches(p_language text)
returns table(game text, query text, search_count bigint)
language sql stable security invoker set search_path = '' as $$
  select * from game_search_stats.rankings(p_language);
$$;

revoke execute on function game_search_stats.record_term(text,text,text), game_search_stats.rankings(text),
  public.record_game_search(text,text,text), public.get_game_searches(text) from public;
grant execute on function game_search_stats.record_term(text,text,text), game_search_stats.rankings(text),
  public.record_game_search(text,text,text), public.get_game_searches(text) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
