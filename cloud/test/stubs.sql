create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema extensions; create extension pgcrypto schema extensions;
grant usage on schema auth, storage, extensions, public to anon, authenticated, service_role;
create table auth.users(id uuid primary key default gen_random_uuid(), email text unique, pass text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets,name text,data bytea,created_at timestamptz default now(),unique(bucket_id,name));
alter table storage.objects enable row level security;
grant all on storage.objects to authenticated, anon, service_role; grant select on storage.buckets to authenticated;
