alter table public.quiz_questions add column audio_url text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('quiz-audio','quiz-audio',true,2097152,array['audio/mpeg']);
create policy quiz_audio_member_insert on storage.objects for insert to authenticated
with check (bucket_id='quiz-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy quiz_audio_insert_guard on storage.objects as restrictive for insert to anon,authenticated
with check (bucket_id<>'quiz-audio' or ((select auth.uid()) is not null
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false)=false
 and lower(storage.extension(name))='mp3'));
