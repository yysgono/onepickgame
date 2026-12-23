-- Only change the search predicate. Preserve ranking, visibility, pagination and grants.
set local lock_timeout = '1s';
do $migration$
declare
  target regprocedure := 'public.get_worldcup_home_rows(jsonb,text,text,boolean)'::regprocedure;
  definition text := pg_get_functiondef(target);
  prior text := $before$
        -- Search values, not JSON keys, in every title/description/candidate translation.
        select 1 from jsonb_path_query(
          jsonb_build_array(w.title,w.description,to_jsonb(w)->'desc',w.title_translations,w.description_translations,w.tags,
            (select jsonb_agg(jsonb_build_array(c->'name',c->'title',c->'name_translations',c->'title_translations'))
              from jsonb_array_elements(case when jsonb_typeof(w.data::jsonb)='array' then w.data::jsonb else '[]'::jsonb end) c)),
          '$.** ? (@.type() == "string")'
        ) text_value
        where position(v_search in lower(regexp_replace(btrim(text_value #>> '{}'), '^#+',''))) > 0$before$;
  replacement text := $after$
        -- Read the compact cup fields first. There is no legacy "desc" column.
        select 1 from jsonb_path_query(
          jsonb_build_array(w.title,w.description,w.title_translations,w.description_translations,w.tags),
          '$.** ? (@.type() == "string")'
        ) v where position(v_search in lower(regexp_replace(btrim(v #>> '{}'), '^#+',''))) > 0
      ) or exists (
        -- Stop at the first matching candidate, without rebuilding the whole array.
        select 1 from jsonb_array_elements(
          case when jsonb_typeof(w.data)='array' then w.data else '[]'::jsonb end
        ) c
        where case when jsonb_typeof(c->'name') = 'string' and not (c ?| array['title','name_translations','title_translations'])
            then position(v_search in lower(ltrim(btrim(c->>'name'),'#'))) > 0
            else exists (
              select 1 from jsonb_path_query(
                jsonb_build_array(c->'name',c->'title',c->'name_translations',c->'title_translations'),
                '$.** ? (@.type() == "string")'
              ) v where position(v_search in lower(ltrim(btrim(v #>> '{}'),'#'))) > 0
            ) end$after$;
begin
  if exists (select 1 from pg_attribute where attrelid='public.worldcups'::regclass
      and attname='desc' and not attisdropped) then
    raise exception 'Review legacy worldcup description field before changing search';
  end if;
  if position(replacement in definition)>0 then return; end if;
  if position(prior in definition)=0 then
    raise exception 'Unexpected worldcup search predicate';
  end if;
  execute replace(definition,prior,replacement);
  perform public.get_worldcup_home_rows('[{"key":"search","offset":0,"limit":1,"sort":"popular"}]'::jsonb,'롤','',false);
end;
$migration$;
