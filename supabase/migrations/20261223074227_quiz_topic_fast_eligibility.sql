-- Bound lock waits so a concurrent editor is not held up by this migration.
set local lock_timeout='600ms';
-- Only 1,300 of 45,849 questions were OX enabled at rollout. Keep the exact
-- all-question validation after the indexed eligibility check.
create index quiz_questions_ox_quiz_idx on public.quiz_questions(quiz_id) where answer_match_options ? 'ox';
create index quiz_questions_sound_quiz_idx on public.quiz_questions(quiz_id) where nullif(audio_url,'') is not null;
CREATE OR REPLACE FUNCTION public.quiz_collections_v1(p_lang text, p_type text)
 RETURNS TABLE(id uuid, title text, thumbnail_url text, question_count integer)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '4500ms'
AS $function$
with base as materialized (
 select q.id,q.category,q.play_count,q.created_at,q.question_count,
 coalesce(nullif(trim(q.title_translations->>p_lang),''),case when q.original_language=p_lang then q.title end) label,
 lower(left(coalesce(nullif(q.title_translations->>'ko',''),q.title),150)) subject
 from public.quizzes q where q.deleted_at is null and q.is_published and q.question_count>0
 and p_lang in ('ko','en','ja','zh','fr','es','vi','de','id','it','pl','cs','nl','ru','pt','hi','tr','ar','th','bn')
 and (q.original_language=p_lang or p_lang=any(q.content_languages))
), chosen as (
 select b.* from base b where b.label is not null and b.subject !~ '(av 배우|성인 배우)' and
 case p_type
 when 'sound' then exists(select 1 from public.quiz_questions z where z.quiz_id=b.id and nullif(z.audio_url,'') is not null)
 when 'ox' then case when exists (
   select 1 from public.quiz_questions candidate
   where candidate.quiz_id=b.id and candidate.answer_match_options ? 'ox'
  ) then (select count(*)=b.question_count and bool_and(coalesce((z.answer_match_options#>>'{ox,mode}') in ('both','ox')
  and (z.answer_match_options#>>'{ox,correctIndex}') in ('0','1') and length(trim(z.answer_match_options#>>array['ox','statements',p_lang]))>0,false))
  and count(distinct z.answer_match_options#>>'{ox,mode}')=1 from public.quiz_questions z where z.quiz_id=b.id) else false end
 when 'knowledge' then b.category='knowledge' and b.subject ~ '(국기|수도|세계|화폐|신화|문화재|미술|공룡|표지판|사투리|띄어쓰기|확장자|생활용품)'
 when 'people' then (b.category='person' or b.subject ~ '(배우|유명인|선수|아이돌|인물|연예인|가수|아나운서|래퍼|출연자)') and b.subject !~ '(그룹|로고|시즌|팀|노래|뮤직비디오|제목|드라마 명장면)'
 when 'picture' then exists(select 1 from public.quiz_questions z where z.quiz_id=b.id and nullif(z.image_url,'') is not null and z.image_url !~* 'youtu(be[.]com|[.]be)')
 when 'math' then b.subject ~ '(장보기|백분율|계량컵|인분 조절|축척|로마 숫자|시계 읽기|달력|버스 시간표|단위 변환|계산|구구단|분수 퀴즈)'
 else false end
)
select c.id,c.label,q.thumbnail_url,c.question_count::integer from chosen c join public.quizzes q on q.id=c.id
order by c.play_count desc nulls last,c.created_at desc,c.id limit 500
$function$
;