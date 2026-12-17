-- A small public result set, never player identifiers or full candidate pools.
create function public.get_worldcup_next_games(p_id uuid, p_lang text)
returns table(kind text, id uuid, title text, thumbnail_url text)
language sql stable security invoker
set search_path = public, pg_temp
as $$
  with origin as (
    select w.id, w.category, lower(coalesce(nullif(w.title_translations->>'ko', ''), w.title)) subject
    from public.worldcups w where w.id = p_id and w.deleted_at is null
      and p_lang in ('en','ko','ja','zh','es','fr','vi','de','ru','id','pt','hi','tr','th','ar','bn','it','pl','nl','cs')
  ), terms as (
    -- Use the same topic across locales. Generic game/format words are not topics.
    select distinct word from origin,
      lateral regexp_split_to_table(left(subject, 180), '[^[:alnum:]가-힣]+') as term(word)
    where char_length(word) >= 2 and word !~ '^[0-9]+강?$'
      and word not in ('이상형','월드컵','누구','순위','최고','최고의','최애','고르기','랭킹',
        '인기','역대','한국','국내','해외','남자','여자','여성','남성','캐릭터','게임','선수',
        '추천','버전','토너먼트','pick','your','favorite','favourite','the','of','bracket',
        'character','characters','best','world','cup','game','ultimate','ranking','tournament')
  ), quiz as (
    select 'quiz'::text kind, q.id, coalesce(nullif(btrim(q.title_translations->>p_lang),''),q.title) title,
           q.thumbnail_url
    from public.quizzes q join origin o on q.source_worldcup_ids @> array[o.id::text]
    where q.is_published and q.deleted_at is null and q.question_count > 0
      and (p_lang = q.original_language or p_lang = any(q.content_languages))
    order by q.play_count desc nulls last, q.created_at desc, q.id limit 1
  ), ranked as (
    select w.id, (w.category = o.category) as same_category, w.created_at, coalesce(p.play_count,0) plays,
      (select count(*) from terms t
       where t.word = any(regexp_split_to_array(lower(coalesce(nullif(w.title_translations->>'ko',''), w.title)), '[^[:alnum:]가-힣]+'))) as hits
    from origin o join public.worldcups w on w.id <> o.id and w.deleted_at is null
    left join public.get_worldcup_play_counts() p on p.cup_id = w.id::text
  ), choices as (
    select r.id, row_number() over (order by hits desc, same_category desc nulls last, plays desc, created_at desc, r.id) as pos
    from ranked r order by pos limit (4 - (select count(*) from quiz))
  )
  select g.kind, g.id, g.title, g.thumbnail_url from (
    select q.*, 0::bigint pos from quiz q
    union all
    select 'worldcup', w.id, coalesce(nullif(btrim(w.title_translations->>p_lang),''), w.title),
           coalesce(nullif(w.data->0->>'image',''), w.data->0->>'image_url'), c.pos
    from choices c join public.worldcups w on w.id=c.id
  ) g order by g.pos;
$$;

revoke all on function public.get_worldcup_next_games(uuid, text) from public;
grant execute on function public.get_worldcup_next_games(uuid, text) to anon, authenticated, service_role;
