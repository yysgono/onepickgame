SET LOCAL lock_timeout = '700ms';
SET LOCAL statement_timeout = '10s';
DO $check$
BEGIN
  IF md5(pg_get_functiondef('public.search_top_nine_public_boards(text,text,text,integer)'::regprocedure)) IS DISTINCT FROM 'fe754cddda3ad9f184fea7a91709396b' THEN
    RAISE EXCEPTION 'Unexpected search_top_nine_public_boards revision';
  END IF;
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_attribute
    WHERE attrelid='public.top_nine_public_boards'::regclass AND attname='source_worldcup_ids'
      AND atttypid='uuid[]'::regtype AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc
    WHERE oid='public.search_top_nine_public_boards(text,text,text,integer)'::regprocedure
      AND NOT prosecdef AND provolatile='s'
  ) THEN RAISE EXCEPTION 'Unexpected board search schema'; END IF;
END $check$;
CREATE OR REPLACE FUNCTION public.search_top_nine_public_boards(p_query text DEFAULT ''::text, p_category text DEFAULT 'all'::text, p_sort text DEFAULT 'latest'::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE term text:=lower(left(btrim(coalesce(p_query,'')),100));result jsonb;
BEGIN
 IF p_offset<0 OR p_offset>1000000 OR p_sort NOT IN ('latest','popular') THEN RAISE EXCEPTION 'INVALID_SEARCH';END IF;

 -- Calculate matching public source IDs once for this term. Never expand source
 -- metadata per board, and never compare the contents of image URLs or keys.
 WITH matching_sources AS MATERIALIZED (
   SELECT w.id
   FROM public.worldcups w
   LEFT JOIN public.top_nine_templates t ON t.source_worldcup_id=w.id
   WHERE term<>'' AND w.deleted_at IS NULL
     AND EXISTS (
       SELECT 1 FROM jsonb_path_query(
         jsonb_build_array(w.title,w.title_translations,t.title_translations),
         '$.** ? (@.type() == "string")'
       ) v WHERE position(term in lower(v #>> '{}'))>0
     )
 ), matched AS (
   SELECT b.id, b.view_count, b.created_at,
     public.game_title_rank(to_jsonb(b.title),term) AS title_hit
   FROM public.top_nine_public_boards b
   WHERE (to_jsonb(b)->>'deleted_at') IS NULL
     AND coalesce(to_jsonb(b)->>'unlisted','false')<>'true'
     AND (coalesce(p_category,'all')='all' OR b.category=p_category)
     AND (
       term=''
       OR position(term in lower(b.title))>0
       OR position(term in lower(b.guest_nickname))>0
       OR b.source_worldcup_ids && ARRAY(SELECT id FROM matching_sources)
       OR EXISTS (
         SELECT 1 FROM jsonb_path_query(
           (SELECT jsonb_agg(jsonb_build_array(slot->'name',slot->'name_translations',slot->'title'))
              FROM jsonb_array_elements(
                CASE WHEN jsonb_typeof(b.slots)='array' THEN b.slots ELSE '[]'::jsonb END
              ) slot),
           '$.** ? (@.type() == "string")'
         ) v WHERE position(term in lower(v #>> '{}'))>0
       )
     )
 ), page AS MATERIALIZED (
   SELECT id,title_hit,CASE WHEN p_sort='popular' THEN coalesce(view_count,0) END AS popularity,created_at
   FROM matched ORDER BY title_hit DESC,popularity DESC,created_at DESC,id OFFSET p_offset LIMIT 12
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',b.id,'title',b.title,'slots',b.slots,'show_names',b.show_names,
   'show_ranks',b.show_ranks,'created_at',b.created_at,'author_id',b.author_id,
   'guest_nickname',b.guest_nickname,'source_worldcup_ids',b.source_worldcup_ids,
   'category',b.category,'view_count',b.view_count
 ) ORDER BY p.title_hit DESC,p.popularity DESC,p.created_at DESC,p.id),'[]'::jsonb)
 INTO result FROM page p JOIN public.top_nine_public_boards b ON b.id=p.id;
 RETURN result;
END $function$;
