create function public.quiz_neighbors_v1(p_quiz uuid,p_lang text)
returns table(id uuid,title text,thumbnail_url text)
language sql stable security invoker set search_path='' set statement_timeout='1500ms' as $fn$
with available as materialized (
 select q.id,q.category,q.source_worldcup_ids,q.play_count,q.created_at,
 coalesce(nullif(trim(q.title_translations->>p_lang),''),case when q.original_language=p_lang then q.title end) label,
 lower(left(coalesce(nullif(q.title_translations->>'ko',''),q.title),150)) subject
 from public.quizzes q where q.deleted_at is null and q.is_published and q.question_count>0
 and p_lang in ('ko','en','ja','zh','fr','es','vi','de','id','it','pl','cs','nl','ru','pt','hi','tr','th','ar','bn')
 and (q.original_language=p_lang or p_lang=any(q.content_languages))
), tags as materialized (
 select a.*, substring(replace(subject,'냥코 대전쟁','냥코대전쟁') from '(포켓몬|원피스|냥코 ?대전쟁|쿠키런|레고|리그 오브 레전드|명조|젠레스 존 제로|마리오 카트|스타크래프트|브롤스타즈|킹피스|아이돌|야구|축구|배드민턴|틱톡커|하트시그널|나는 솔로|드라마|헤어스타일|트로트|버튜버|래퍼|로고|아나운서|신화)') franchise,
 case when subject ~ '(세계 수도|국기 보고|세계 화폐|세계 여행지)' then 'geo'
 when subject ~ '(로마 숫자|시계 읽기)' then 'numbers'
 when subject ~ '(나무 이름|식물|꽃 이름|버섯)' then 'plant'
 when subject ~ '(고양이 품종|강아지 견종)' then 'pet'
 when subject ~ '밴드' then 'band'
 when subject ~ '(유명인|인물 맞히기)' then 'famous'
 when subject ~ '(배우|연예인)' then 'actors'
 when subject ~ '(등산지|명산)' then 'mountain'
 end topic from available a where label is not null and subject !~ '(av 배우|성인 배우)'
), ranked as (
 select b.id,b.label,case when a.franchise=b.franchise then 5
 when a.source_worldcup_ids && b.source_worldcup_ids then 4
 when a.topic=b.topic then 3
 when a.category=b.category and a.category in ('animation','sports','animals_plants','food','travel','game','brands','movie_drama','entertainment','person') then 1 else 0 end score,
 b.play_count,b.created_at
 from tags a join tags b on a.id<>b.id and a.label<>b.label where a.id=p_quiz
), chosen as (
 select distinct on (label) * from ranked where score>0 order by label,score desc,play_count desc nulls last,id
)
select c.id,c.label,case when left(q.thumbnail_url,4)='http' then q.thumbnail_url end from chosen c join public.quizzes q on q.id=c.id
order by score desc,c.play_count desc nulls last,c.created_at desc,c.id limit 4
$fn$;
revoke all on function public.quiz_neighbors_v1(uuid,text) from public;
grant execute on function public.quiz_neighbors_v1(uuid,text) to anon, authenticated, service_role;
create table public.quiz_referral_daily_v1(
 day_kst date not null, placement text not null, action_name text not null, total bigint not null default 0,
 primary key(day_kst,placement,action_name)
);
alter table public.quiz_referral_daily_v1 enable row level security;
revoke all on table public.quiz_referral_daily_v1 from public, anon, authenticated;
create function public.count_quiz_referral_v1(p_placement text,p_action text)
returns void language plpgsql security definer set search_path='' set lock_timeout='300ms' as $count$
begin
 if p_placement in ('cup_setup','cup_result','quiz_setup','quiz_result','recent') and p_action in ('click','start') then
 insert into public.quiz_referral_daily_v1 as d(day_kst,placement,action_name,total)
 values ((now() at time zone 'Asia/Seoul')::date,p_placement,p_action,1)
 on conflict(day_kst,placement,action_name) do update set total=d.total+1;
 end if;
end;
$count$;
revoke all on function public.count_quiz_referral_v1(text,text) from public;
grant execute on function public.count_quiz_referral_v1(text,text) to anon, authenticated;
