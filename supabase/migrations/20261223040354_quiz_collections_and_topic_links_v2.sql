create function public.quiz_collections_v1(p_lang text,p_type text)
returns table(id uuid,title text,thumbnail_url text,question_count integer)
language sql stable security invoker set search_path='' set statement_timeout='4500ms' as $collection$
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
 when 'ox' then (select count(*)=b.question_count and bool_and(coalesce((z.answer_match_options#>>'{ox,mode}') in ('both','ox')
  and (z.answer_match_options#>>'{ox,correctIndex}') in ('0','1') and length(trim(z.answer_match_options#>>array['ox','statements',p_lang]))>0,false))
  and count(distinct z.answer_match_options#>>'{ox,mode}')=1 from public.quiz_questions z where z.quiz_id=b.id)
 when 'knowledge' then b.category='knowledge' and b.subject ~ '(국기|수도|세계|화폐|신화|문화재|미술|공룡|표지판|사투리|띄어쓰기|확장자|생활용품)'
 when 'people' then (b.category='person' or b.subject ~ '(배우|유명인|선수|아이돌|인물|연예인|가수|아나운서|래퍼|출연자)') and b.subject !~ '(그룹|로고|시즌|팀|노래|뮤직비디오|제목|드라마 명장면)'
 when 'picture' then exists(select 1 from public.quiz_questions z where z.quiz_id=b.id and nullif(z.image_url,'') is not null and z.image_url !~* 'youtu(be[.]com|[.]be)')
 when 'math' then b.subject ~ '(장보기|백분율|계량컵|인분 조절|축척|로마 숫자|시계 읽기|달력|버스 시간표|단위 변환|계산|구구단|분수 퀴즈)'
 else false end
)
select c.id,c.label,q.thumbnail_url,c.question_count::integer from chosen c join public.quizzes q on q.id=c.id
order by c.play_count desc nulls last,c.created_at desc,c.id limit 500
$collection$;
revoke all on function public.quiz_collections_v1(text,text) from public;
grant execute on function public.quiz_collections_v1(text,text) to anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.quiz_neighbors_v1(p_quiz uuid, p_lang text)
 RETURNS TABLE(id uuid, title text, thumbnail_url text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET statement_timeout TO '1500ms'
AS $function$
with available as materialized (
 select q.id,q.category,q.source_worldcup_ids,q.play_count,q.created_at,
 coalesce(nullif(trim(q.title_translations->>p_lang),''),case when q.original_language=p_lang then q.title end) label,
 lower(left(coalesce(nullif(q.title_translations->>'ko',''),q.title),150)) subject
 from public.quizzes q where q.deleted_at is null and q.is_published and q.question_count>0
 and p_lang in ('ko','en','ja','zh','fr','es','vi','de','id','it','pl','cs','nl','ru','pt','hi','tr','th','ar','bn')
 and (q.original_language=p_lang or p_lang=any(q.content_languages))
), tags as materialized (
 select a.*, substring(replace(subject,'냥코 대전쟁','냥코대전쟁') from '(포켓몬|원피스|냥코 ?대전쟁|쿠키런|레고|리그 오브 레전드|명조|젠레스 존 제로|마리오 카트|스타크래프트|브롤스타즈|킹피스|아이돌|야구|축구|배드민턴|틱톡커|하트시그널|나는 솔로|드라마|헤어스타일|트로트|버튜버|래퍼|로고|아나운서|신화)') franchise,
 case
 when subject ~ '(전라도|경상도|사투리|방언|띄어쓰기|맞춤법)' then 'language'
 when subject ~ '(악기 소리|절대음감|피아노|음이름)' then 'music'
 when subject ~ '(효과음|발사음|공격 소리)' then 'gameaudio'
 when subject ~ '(소리|신호음|사운드|낙하음|울음소리)' then 'audio'
 when subject ~ '(버스 시간표|시계 읽기|달력|요일 계산)' then 'time'
 when subject ~ '(장보기|백분율|계량컵|인분 조절|축척|로마 숫자|단위 변환|계산)' then 'math'
 when subject ~ '(좌석 배치|길 찾기|교통안전표지|표지판|방향 찾기)' then 'direction'
 when subject ~ '(생활용품|파일 확장자|집수리|도구)' then 'daily'
 when subject ~ '(옛 동전|화폐|통화 코드)' then 'money'
 when subject ~ '(세계 수도|국기|국가번호|세계 여행지|국제전화|나라 이름)' then 'geo'
 when subject ~ '(눈만 보고)' then 'eyes'
 when subject ~ '(나무 이름|식물|꽃 이름|버섯)' then 'plant'
 when subject ~ '(고양이 품종|견종)' then 'pet'
 when subject ~ '(새알|새 이름|새 종류)' then 'birds'
 when subject ~ '(수족관|물고기|해양)' then 'sea'
 when subject ~ '밴드' then 'band'
 when subject ~ '(유명인|인물 맞히기)' then 'famous'
 when subject ~ '(배우|연예인)' then 'actors'
 when subject ~ '(등산지|명산)' then 'mountain'
 end topic from available a where label is not null and subject !~ '(av 배우|성인 배우)'
), ranked as (
 select b.id,b.label,case when a.franchise=b.franchise or a.topic=b.topic then 6
 when a.source_worldcup_ids && b.source_worldcup_ids then 5
 when a.topic in ('music','audio','gameaudio') and b.topic in ('music','audio','gameaudio') then 3
 when a.topic in ('money','geo') and b.topic in ('money','geo') then 3
 when a.topic in ('time','math') and b.topic in ('time','math') then 3
 when a.topic in ('daily','direction') and b.topic in ('daily','direction') then 3
 when a.topic in ('actors','eyes','famous') and b.topic in ('actors','eyes','famous') then 3
 when a.category='knowledge' and b.category='knowledge' and b.topic is not null then 1
 when a.category=b.category and a.category in ('animation','sports','animals_plants','food','travel','game','brands','movie_drama','entertainment','person') then 1 else 0 end score,
 b.play_count,b.created_at
 from tags a join tags b on a.id<>b.id and a.label<>b.label where a.id=p_quiz
), chosen as (
 select distinct on (label) * from ranked where score>0 order by label,score desc,play_count desc nulls last,id
)
select c.id,c.label,case when left(q.thumbnail_url,4)='http' then q.thumbnail_url end from chosen c join public.quizzes q on q.id=c.id
order by score desc,c.play_count desc nulls last,c.created_at desc,c.id limit 4
$function$;