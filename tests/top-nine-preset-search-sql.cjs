// Isolated PostgreSQL 17 test: node tests/top-nine-preset-search-sql.cjs | psql -X -v ON_ERROR_STOP=1 -d empty_test_db
// Do not run on a hosted project. All fixtures and schema changes roll back.
const fs = require('node:fs');
const old = fs.readFileSync('supabase/migrations/20261223085650_word_first_game_search.sql','utf8');
const migration = fs.readFileSync('supabase/migrations/20261230125100_rank_nine_preset_search.sql','utf8');
const rank = old.slice(0,old.indexOf('$rank$;')+7);
const start = old.indexOf('CREATE OR REPLACE FUNCTION public.search_top_nine_sources(');
const previous = old.slice(start).split('$function$').slice(0,2).join('$function$')+'$function$';
const sql = `
begin;
create role anon;
create role authenticated;
create role service_role;
create table public.worldcups(id uuid primary key, title text,title_translations jsonb,category text,original_language text,
  created_at timestamptz default now(),deleted_at timestamptz,data jsonb,tier_preset_thumbnail_url text);
create table public.top_nine_templates(source_worldcup_id uuid primary key,enabled boolean,sort_order integer,
  title_translations jsonb,topic text);
create table public.top_nine_template_categories(source_worldcup_id uuid primary key,category text);
create table public.top_nine_public_boards(source_worldcup_ids uuid[],view_count bigint,visible boolean default true);
alter table public.top_nine_public_boards enable row level security;
create policy only_visible on public.top_nine_public_boards for select using(visible);
grant select on all tables in schema public to anon,authenticated;
create function public.fixture_id(n integer) returns uuid language sql immutable as 'select lpad(n::text,32,''0'')::uuid';
create function public.get_worldcup_play_counts() returns table(cup_id text,play_count bigint)
  language sql stable as $$select public.fixture_id(n)::text,amount::bigint from (values(1,700),(5,9),(6,41),(7,200)) p(n,amount)$$;
${rank}
${previous};
insert into worldcups(id,title,category,deleted_at,data)
  select fixture_id(n),case when n in (2,7) then '여돌판' when n=4 then 'Other'
    when n<=8 then '여돌' else 'page example' end,'game',case when n=8 then now() end,'[{"image":"fallback.webp"}]'
  from generate_series(1,73) n;
insert into top_nine_templates(source_worldcup_id,enabled,sort_order,title_translations)
  select fixture_id(n),n<>7,n,case when n=4 then '{"ko":"최애 여돌", "en":"My picks"}'::jsonb end
  from generate_series(1,73) n where n not in (5,6);
insert into top_nine_template_categories values(fixture_id(2),'kpop'),(fixture_id(3),'person');
insert into top_nine_public_boards values
 (array[fixture_id(1)],1,true),(array[fixture_id(2)],2000,true),(array[fixture_id(3)],900,true),
 (array[fixture_id(3)],100,true),(array[fixture_id(4)],1000,true),(array[fixture_id(4),fixture_id(2)],10000,true),
 (array[fixture_id(1)],99999,false),(array[fixture_id(8)],88888,true);
insert into top_nine_public_boards(source_worldcup_ids,view_count)
  select array[fixture_id(n)],n from generate_series(9,73) n;
set local role anon;
create temp table before_search as select public.search_top_nine_sources('',0,true) as cards;
reset role;
${migration}
set local role anon;
do $test$
declare found_ids uuid[]; page_ids uuid[]; q jsonb;
begin
  if public.search_top_nine_sources('',0,true) is distinct from (select cards from before_search) then
    raise exception 'Empty recommendation feed changed';
  end if;
  q := public.search_top_nine_sources('여돌',0,false);
  select array_agg((v->>'id')::uuid order by pos) into found_ids from jsonb_array_elements(q) with ordinality x(v,pos);
  if found_ids is distinct from array[fixture_id(3),fixture_id(4),fixture_id(1),fixture_id(2),fixture_id(6),fixture_id(5),fixture_id(7)] then
    raise exception 'Wrong order %',found_ids;
  end if;
  if q->0->>'thumbnail' is distinct from 'fallback.webp' or q->0 ?| array['score','data','views','hit','pos','original_language'] then
    raise exception 'Unexpected card projection';
  end if;
  if jsonb_array_length(public.search_top_nine_sources('여돌',0,true))<>4 then raise exception 'Non-preset leak'; end if;
  if public.opg_nine_ranked_sources('여돌',0,true,'games')->0->>'id' is distinct from fixture_id(4)::text
    or jsonb_array_length(public.opg_nine_ranked_sources('여돌',0,true,'games'))<>2
    or public.opg_nine_ranked_sources('여돌',0,true,'celebrities')->0->>'id' is distinct from fixture_id(3)::text
    or public.opg_nine_ranked_sources('여돌',0,true,'kpop')->0->>'id' is distinct from fixture_id(2)::text then
    raise exception 'Saved or inferred category mismatch';
  end if;
  select array_agg((v->>'id')::uuid order by n,pos) into page_ids
  from generate_series(0,60,30) n cross join lateral jsonb_array_elements(public.search_top_nine_sources('page',n,false)) with ordinality x(v,pos);
  if page_ids is distinct from array(select fixture_id(n) from generate_series(73,9,-1) n) then raise exception 'Pagination'; end if;
  if jsonb_array_length(public.opg_nine_ranked_sources('page',0,true,'games'))<>31 or
    public.opg_nine_ranked_sources('page',30,true,'games')->0->>'id' is distinct from fixture_id(43)::text
    then raise exception 'Category paging'; end if;
end
$test$;
reset role;
rollback;`;
console.log(sql);
