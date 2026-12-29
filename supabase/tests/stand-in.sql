-- The parts of Supabase that the tables lean on, for a throwaway Postgres. Never run on a real project.
-- As on Supabase, `postgres` is no superuser, owns the tables and has generous default rights to undo.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role supabase_auth_admin nologin noinherit;
create role owner_like nologin bypassrls;
grant anon, authenticated to owner_like;
create schema auth authorization supabase_auth_admin;
create table auth.users (id uuid primary key, email varchar(255), created_at timestamptz default now(),
  last_sign_in_at timestamptz, email_confirmed_at timestamptz default now());
alter table auth.users owner to supabase_auth_admin;
create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade,
  factor_id uuid);
alter table auth.sessions owner to supabase_auth_admin;
create type auth.factor_status as enum ('unverified', 'verified');
create table auth.mfa_factors (id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade,
  status auth.factor_status not null, factor_type text not null default 'totp');
alter table auth.mfa_factors owner to supabase_auth_admin;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role, owner_like;
grant all on all tables in schema auth to owner_like;
grant create on database :"db" to owner_like;
grant usage, create on schema public to owner_like;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges for role owner_like in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role owner_like in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role owner_like in schema public grant all on sequences to anon, authenticated, service_role;
