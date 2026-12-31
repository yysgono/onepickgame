set local lock_timeout = '1500ms';

-- Append only the delta, never backfill an intentionally curated quiz. Run with
-- the editor's existing rights. Lock linked quizzes in a stable order, so edits
-- to different source cups cannot race to reuse the same question position.
create function opg_internal.append_worldcup_quiz_candidates()
returns trigger language plpgsql security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  quiz record;
  previous jsonb;
  additions jsonb;
  templates uuid[];
  template public.quiz_questions%rowtype;
  candidate jsonb;
  translation record;
  old_name text;
  new_name text;
  old_parts text[];
  new_parts text[];
  label text;
  part integer;
  pack jsonb;
  choices jsonb;
  seen jsonb;
  prompt text;
  total integer;
  last_position integer;
  added integer;
  n integer;
  rotation integer;
  answer integer;
  ox_mode text;
  ox_index integer;
  ox_option integer;
  settings jsonb;
  statements jsonb;
  separator constant text := '[[:space:]]+-[[:space:]]+|[[:space:]]{2,}';
  other_answer constant text := '연도|년도|몇 *년|나라|국가|분야|업종|국적|출신지|수도 맞|[[:<:]](years?|country|countries|nationality|industry|capital)[[:>:]]';
  ox_text constant jsonb := '{
    "ko":"사진 속 정답은 ‘%s’입니다.", "en":"The answer is “%s”.", "ja":"写真の答えは「%s」です。",
    "zh":"这张图片的答案是“%s”。", "es":"La respuesta es «%s».", "fr":"La réponse est « %s ».",
    "vi":"Đáp án là “%s”.", "de":"Die Antwort ist „%s“.", "ru":"Правильный ответ — «%s».",
    "id":"Jawabannya adalah “%s”.", "pt":"A resposta é “%s”.", "hi":"सही उत्तर “%s” है।",
    "tr":"Doğru cevap “%s”.", "th":"คำตอบคือ “%s”", "ar":"الإجابة هي «%s».",
    "bn":"সঠিক উত্তর হলো “%s”।", "it":"La risposta è «%s».", "pl":"Poprawna odpowiedź to „%s”.",
    "nl":"Het antwoord is ‘%s’.", "cs":"Správná odpověď je „%s“."
  }';
begin
  if new.owner is null or new.owner is distinct from old.owner or new.creator is distinct from new.owner
     or (auth.uid() is not null and auth.uid() <> new.owner)
     or not exists (select 1 from public.profiles p where p.id = new.owner and p.is_admin)
  then return new; end if;

  for quiz in
    select q.id, q.original_language
    from public.quizzes q
    where q.user_id = new.owner and q.deleted_at is null
      and new.id::text = any(q.source_worldcup_ids)
      and concat_ws(' ',q.title,q.title_translations->>'ko',q.title_translations->>'en') !~* other_answer
      and exists (select 1 from public.quiz_questions x where x.quiz_id = q.id
                  and x.source_worldcup_id = new.id::text and x.source_candidate_id is not null)
    order by q.id for update
  loop
    if previous is null then
      -- Compute once per edited cup, only when a linked quiz actually exists.
      with before_edit as materialized (
        select c->>'id' cid, btrim(c->>'name') nm, btrim(c->>'image') img
        from jsonb_array_elements(old.data) c
      ), proposed as (
        select c->>'id' cid, btrim(c->>'name') nm, btrim(c->>'image') img, pos,
               count(*) over (partition by c->>'id') copies
        from jsonb_array_elements(new.data) with ordinality a(c,pos)
      )
      select
        (select coalesce(jsonb_object_agg(cid,nm) filter (where cid is not null),'{}') from before_edit),
        (select jsonb_agg(jsonb_build_object('id',cid,'name',nm,'image',img) order by pos)
         from proposed x where copies=1 and nullif(btrim(cid),'') is not null
           and nullif(nm,'') is not null and img ~ '^https?://'
           and img !~* '(youtube\.com/|youtu\.be/)'
           and not exists (select from before_edit b where b.cid=x.cid)
           and not exists (select from before_edit b where b.img=x.img)
           and not exists (select from before_edit b where lower(b.nm)=lower(x.nm)))
      into previous, additions;
      if additions is null then return new; end if;
    end if;

    -- Only use a repeated photo-identification prompt. Check the actual answer
    -- against the original roster, not just source_name (also set on year quizzes).
    begin
      with linked as materialized (
        select x.id, x.question_text, x.sort_order,
          coalesce(x.question_type='multiple_choice' and nullif(x.audio_url,'') is null
            and nullif(x.image_url,'') is not null
            and concat_ws(' ',x.question_text,x.question_translations->>'ko',x.question_translations->>'en') !~* other_answer
            and (a.answer = a.nm or a.answer = any(regexp_split_to_array(a.nm,separator)))
            and a.answer !~ '^[0-9]{4}(년)?$',false) as direct
        from public.quiz_questions x
        cross join lateral (select btrim(x.options->>x.correct_index) answer,
                                   previous->>x.source_candidate_id nm) a
        where x.quiz_id = quiz.id and x.source_worldcup_id = new.id::text
          and previous ? x.source_candidate_id
      )
      select question_text, array_agg(id order by sort_order desc, id)
        into prompt, templates
      from linked where not exists (select from linked where not direct)
      group by question_text having count(*)>=2
      order by count(*) desc, max(sort_order) desc limit 1;
      if templates is null or nullif(btrim(prompt),'') is null then continue; end if;

      select count(*), max(x.sort_order) into total,last_position from public.quiz_questions x where x.quiz_id=quiz.id;
      select jsonb_object_agg(k,true) into seen from public.quiz_questions x
        cross join lateral unnest(array[
          'id:'||x.source_worldcup_id||':'||x.source_candidate_id, 'img:'||btrim(x.image_url),
          'name:'||regexp_replace(lower(x.answer_match_options->>'source_name'),'[[:space:]]','','g'),
          'name:'||regexp_replace(lower(x.options->>x.correct_index),'[[:space:]]','','g')
        ]) k where x.quiz_id=quiz.id and k is not null;
      added := 0;

      <<next_candidate>>
      for candidate in select value from jsonb_array_elements(additions) loop
        new_name := candidate->>'name';
        if seen ?| array['id:'||new.id::text||':'||(candidate->>'id'), 'img:'||(candidate->>'image'),
                     'name:'||regexp_replace(lower(new_name),'[[:space:]]','','g')]
        then continue; end if;

        select * into strict template from public.quiz_questions x
          where x.id=templates[1 + (added % cardinality(templates))] and x.quiz_id=quiz.id;
        old_name := previous->>template.source_candidate_id;
        old_parts := regexp_split_to_array(old_name,separator);
        new_parts := regexp_split_to_array(new_name,separator);
        n := jsonb_array_length(template.options);
        rotation := floor(random()*n)::integer;
        answer := (template.correct_index + rotation) % n;
        choices := '{}';

        -- Rotate all translated option sets together. Keep complete bilingual
        -- labels when used, or carry over the source segment for localized names.
        for translation in
          select key, value from jsonb_each(coalesce(template.options_translations,'{}')
                                   || jsonb_build_object('_base',template.options))
        loop
          if jsonb_typeof(translation.value) is distinct from 'array' then continue; end if;
          if jsonb_array_length(translation.value)<>n then continue; end if;
          label := btrim(translation.value->>template.correct_index);
          part := array_position(old_parts,label);
          label := case
            when label=old_name then new_name
            when part is not null and cardinality(old_parts)=cardinality(new_parts) then new_parts[part]
            else new_name end;
          select jsonb_agg(case when i=template.correct_index then label else translation.value->>i end
                            order by (i+rotation)%n)
          into pack from generate_series(0,n-1) i;
          if (select count(distinct lower(nullif(btrim(v),''))) from jsonb_array_elements_text(pack) v)<>n
          then continue next_candidate; end if;
          choices := choices || jsonb_build_object(translation.key,pack);
        end loop;
        pack := choices->'_base';
        if pack is null or seen ? ('name:'||regexp_replace(lower(pack->>answer),'[[:space:]]','','g'))
        then continue; end if;
        choices := choices - '_base';
        settings := jsonb_build_object('source_name',new_name,'ignore_case',true,'ignore_spaces',true);
        ox_mode := template.answer_match_options #>> '{ox,mode}';
        if ox_mode in ('ox','both') then
          ox_index := floor(random()*2)::integer;
          ox_option := (answer + ox_index) % n;
          select jsonb_object_agg(key, format(value,coalesce(choices->key->>ox_option, pack->>ox_option)))
            into statements from jsonb_each_text(ox_text);
          settings := settings || jsonb_build_object('ox', jsonb_build_object(
            'mode',ox_mode, 'correctIndex',ox_index, 'statements',statements));
        end if;
        insert into public.quiz_questions (
          quiz_id, question_type, question_text, question_translations, image_url, options,
          options_translations, correct_index, answer_match_options, sort_order,
          source_worldcup_id, source_candidate_id, auto_choices
        ) values (
          quiz.id,'multiple_choice',prompt,template.question_translations,candidate->>'image',pack,
          choices,answer,settings,last_position+added+1,new.id::text,candidate->>'id',template.auto_choices
        );
        added := added + 1;
        seen := seen || jsonb_build_object('img:'||(candidate->>'image'),true,
          'name:'||regexp_replace(lower(new_name),'[[:space:]]','','g'), true,
          'name:'||regexp_replace(lower(pack->>answer),'[[:space:]]','','g'),true);
      end loop;
      if added>0 then
        update public.quizzes set question_count=total+added,updated_at=now()
          where id=quiz.id and user_id=new.owner and deleted_at is null;
      end if;
    exception when others then
      -- A malformed or locked quiz must not discard an unrelated roster edit.
      -- Roll back this quiz's whole append, with no user content in the log.
      raise warning 'Worldcup quiz append skipped (%)', sqlstate;
    end;
  end loop;
  return new;
end;
$$;

revoke all on function opg_internal.append_worldcup_quiz_candidates() from public, anon, authenticated;
create trigger opg_append_worldcup_quiz_candidates
after update of data on public.worldcups
for each row when (
  old.deleted_at is null and new.deleted_at is null and
  jsonb_typeof(old.data)='array' and jsonb_typeof(new.data)='array' and
  old.data is distinct from new.data
)
execute function opg_internal.append_worldcup_quiz_candidates();
