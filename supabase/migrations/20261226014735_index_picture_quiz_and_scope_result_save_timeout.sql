set local lock_timeout='400ms';
-- Preserve quiz visibility and the exact existing image filter. Plan only the requested topic.
create index if not exists quiz_questions_picture_quiz_idx on public.quiz_questions(quiz_id)
  where nullif(image_url,'') is not null and image_url !~* 'youtu(be[.]com|[.]be)';
alter function public.quiz_collections_v1(text,text) set plan_cache_mode='force_custom_plan';
-- Keep tournament writes atomic, including the statistics triggers. Only this RPC needs extra time.
alter function public.save_worldcup_result_v1(uuid,uuid,text,text,jsonb) set statement_timeout='7s';
notify pgrst,'reload schema';
