-- A small estimated row count on first play can cause a quadratic
-- candidate x score join. Limit the planner setting to this preview only.
alter function public.refresh_worldcup_card_preview(uuid) set enable_nestloop = off;