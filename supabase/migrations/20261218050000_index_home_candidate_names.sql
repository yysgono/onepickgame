set local lock_timeout = '1s';
set local statement_timeout = '14s';

-- Only candidate labels and words, never media URLs or quiz answers.
create function opg_internal.home_name_keys(items jsonb)
returns text[] language sql immutable parallel safe set search_path = pg_catalog as $$
  select array(
    select distinct key
    from jsonb_array_elements(case when jsonb_typeof(items)='array' then items else '[]'::jsonb end) x
    cross join lateral (
      select x->>'name' as label where jsonb_typeof(x->'name')='string'
      union all
      select value from jsonb_each_text(case when jsonb_typeof(x->'name_translations')='object'
        then x->'name_translations' else '{}'::jsonb end)
    ) labels
    cross join lateral (select lower(btrim(normalize(left(label, 512), NFKC))) as name) n
    cross join lateral unnest(array[name] || regexp_split_to_array(name, '[^[:alnum:]]+')) k(key)
    where char_length(key) between 2 and 100
  )
$$;

grant execute on function opg_internal.home_name_keys(jsonb) to anon, authenticated, service_role;
create index worldcups_home_candidate_keys on public.worldcups
using gin (opg_internal.home_name_keys(data)) where deleted_at is null;

create function public.home_candidate_matches(p_term text)
returns table(cup_id uuid) language sql stable security invoker
set search_path = pg_catalog begin atomic
  select w.id from public.worldcups w
  where w.deleted_at is null and char_length(btrim(p_term)) between 2 and 100
    and opg_internal.home_name_keys(w.data) @> array[lower(btrim(p_term))]
  order by w.id limit 1000;
end;
revoke all on function public.home_candidate_matches(text) from public;
grant execute on function public.home_candidate_matches(text) to anon, authenticated, service_role;
