-- Keep the order used for the generated card description and the two fallback photos.
-- Security invoker keeps the caller's worldcups privileges and row policies.
create view public.platform_worldcup_cards with (security_invoker = true) as
select w.id, w.title, w.title_translations, w.original_language, w.description,
       w.description_translations, w.category, w.created_at,
       jsonb_array_length(pool.items) as candidate_count,
       coalesce((
         select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'name', c.item->'name', 'title', c.item->'title',
           'name_translations', c.item->'name_translations',
           'image', case when c.pos <= 2 then c.item->'image' end,
           'image_url', case when c.pos <= 2 then c.item->'image_url' end
         )) order by c.pos)
         from jsonb_array_elements(jsonb_path_query_array(pool.items, '$[0 to 11]'))
              with ordinality as c(item, pos)
       ), '[]'::jsonb) as data
from public.worldcups w
cross join lateral (
  select case when jsonb_typeof(w.data) = 'array' then w.data else '[]'::jsonb end as items
) pool
where w.deleted_at is null;

revoke all on public.platform_worldcup_cards from public, anon, authenticated, service_role;
grant select on public.platform_worldcup_cards to anon, authenticated, service_role;
