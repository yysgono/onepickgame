-- Only the anonymous home-search reader uses this projection. No extra access
-- to source rows, no materialization, no change to the editor or saved titles.
create view public.home_search_tier_titles_v1 with (security_invoker = true) as
select id, title, title_translations, original_language,
       case when jsonb_typeof(tier_labels) = 'object' then
        jsonb_build_object(
          '_titleTranslations', nullif(tier_labels->'_titleTranslations', title_translations),
          '_originalLanguage', tier_labels->'_originalLanguage',
          '_customPublicTitle', tier_labels->'_customPublicTitle',
          '_sourceWorldcupId', tier_labels->'_sourceWorldcupId',
          '_sourcePresetName', tier_labels->'_sourcePresetName'
        )
        else tier_labels end as tier_labels,
       source_worldcup_id, view_count
from public.tier_lists where deleted_at is null;
revoke all on public.home_search_tier_titles_v1 from public, anon, authenticated, service_role;
grant select on public.home_search_tier_titles_v1 to anon;
notify pgrst, 'reload schema';
