ALTER TABLE public.top_nine_view_sessions_v2 ADD COLUMN IF NOT EXISTS page_language text;

-- Keep v2 available for clients with the previous bundle.
CREATE OR REPLACE FUNCTION public.record_top_nine_view_v3(p_id uuid, p_visitor uuid, p_language text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE recorded integer;
BEGIN
 IF p_id IS NULL OR p_visitor IS NULL THEN RETURN false; END IF;
 -- Missing/deleted/unlisted short-link boards are not gallery entries.
 -- Lock the board first to serialize concurrent records and deletion.
 PERFORM 1 FROM public.top_nine_public_boards WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.top_nine_view_sessions_v2(board_id,visitor_id,page_language)
 VALUES(p_id,p_visitor,CASE WHEN p_language IN ('ko','en','ja','zh','es','fr','vi','de','ru','id','pt','hi','tr','th','ar','bn','it','pl','nl','cs') THEN p_language END) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS recorded=ROW_COUNT;
 IF recorded=0 THEN RETURN false; END IF;
 UPDATE public.top_nine_public_boards
 SET view_count=coalesce(view_count,0)+1 WHERE id=p_id;
 RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.record_top_nine_view_v3(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_top_nine_view_v3(uuid,uuid,text) TO anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.get_admin_top_nine_views_v1()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
 v_start timestamptz := date_trunc('day',now() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul';
 v_result jsonb;
BEGIN
 IF NOT coalesce(public.is_top_nine_moderator(),false) THEN
  RAISE EXCEPTION 'ADMIN_PERMISSION' USING ERRCODE='42501';
 END IF;
 WITH day_counts AS (
  SELECT page_language,count(*) AS n FROM public.top_nine_view_sessions_v2
  WHERE viewed_at>=v_start AND viewed_at<v_start+interval '24 hours' GROUP BY page_language
 )
 SELECT jsonb_build_object(
  'total',coalesce((SELECT sum(coalesce(view_count,0)) FROM public.top_nine_public_boards),0),
  'today',(SELECT coalesce(sum(n),0) FROM day_counts),
  'today_languages',(SELECT coalesce(jsonb_agg(jsonb_build_object('page_language',page_language,'count',n) ORDER BY n DESC,page_language),'[]'::jsonb) FROM day_counts),
  'today_date',(now() AT TIME ZONE 'Asia/Seoul')::date,
  'started_at',(SELECT min(viewed_at) FROM public.top_nine_view_sessions_v2),
  'recent',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.ordinal,'board_id',r.board_id,'title',r.title,'view_count',r.view_count,'viewed_at',r.viewed_at,'page_language',r.page_language) ORDER BY r.ordinal)
    FROM (SELECT row_number() OVER(ORDER BY v.viewed_at DESC,v.board_id,v.visitor_id) ordinal,
      v.board_id,b.title,coalesce(b.view_count,0) view_count,v.viewed_at,v.page_language
      FROM public.top_nine_view_sessions_v2 v JOIN public.top_nine_public_boards b ON b.id=v.board_id
      ORDER BY v.viewed_at DESC,v.board_id,v.visitor_id LIMIT 30) r),'[]'::jsonb)
 ) INTO v_result;
 RETURN v_result;
END $function$;
NOTIFY pgrst, 'reload schema';
