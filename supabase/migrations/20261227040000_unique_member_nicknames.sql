-- Resolve any existing collision with its owner before applying this migration.
-- Keep the display spelling and the original exact-match constraint.
set local lock_timeout = '1500ms';
create unique index profiles_nickname_folded_key
on public.profiles (lower(btrim(nickname)))
where nullif(btrim(nickname), '') is not null;
