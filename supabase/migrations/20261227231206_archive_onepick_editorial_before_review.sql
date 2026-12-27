set local lock_timeout='3s';
set local statement_timeout='30s';
create schema opg_blog_archive_20261228;
revoke all on schema opg_blog_archive_20261228 from public,anon,authenticated;
create table opg_blog_archive_20261228.top9_body as select id,language,slug,title,description,created_at,content,md5(content) oldhash,md5(content) afterhash from public.blog_posts where false;
alter table opg_blog_archive_20261228.top9_body add primary key(id);
alter table opg_blog_archive_20261228.top9_body enable row level security;
revoke all on table opg_blog_archive_20261228.top9_body from public,anon,authenticated;
