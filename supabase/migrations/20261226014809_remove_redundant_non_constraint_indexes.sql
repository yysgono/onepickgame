set local lock_timeout='350ms';
do $$
declare r record;
begin
 for r in select * from (values
  ('tier_lists_created_at_idx','tier_lists_created_at_desc_idx'),
  ('quiz_attempts_quiz_created_idx','quiz_attempts_quiz_id_created_at_idx'),
  ('quiz_attempts_attempt_token_idx','quiz_attempts_attempt_token_key'),
  ('winner_stats_cup_candidate_idx','winner_stats_card_preview_cup_candidate')
 ) as pairs(redundant,retained)
 loop
 if exists(select 1 from pg_index a join pg_index b on a.indrelid=b.indrelid
  where a.indexrelid=to_regclass('public.'||r.redundant) and b.indexrelid=to_regclass('public.'||r.retained)
   and b.indisvalid and b.indisready and b.indislive and not a.indisreplident and not a.indisclustered
   and not exists(select from pg_constraint where conindid=a.indexrelid)
   and replace(pg_get_indexdef(a.indexrelid),r.redundant,r.retained)=pg_get_indexdef(b.indexrelid))
 then execute format('drop index public.%I',r.redundant);
 end if;
 end loop;
end $$;
