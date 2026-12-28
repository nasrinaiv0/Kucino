-- What a signed-in person keeps in Kucino. A guest's things stay on the guest's own device.
--
-- Every table belongs to one person and is locked to them by row level security. The app needs only
-- the publishable key: no secret key exists anywhere in Kucino. Allergies and how somebody eats are
-- never sent here. Deleting the account deletes every row (on delete cascade).

create schema if not exists private;
revoke all on schema private from public;
-- What a later migration adds is closed until that migration opens it.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- A heart is also how a dish is saved: in Kucino they are one and the same.
create table public.hearts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id text not null check (recipe_id ~ '^[a-z0-9_]{1,64}$'),
  version text not null check (version ~ '^[A-Za-z0-9._-]{1,64}$'),
  -- The dish it is a version of, so that two versions loved by one person count once.
  dish text not null check (dish ~ '^[a-z0-9_]{1,64}$'),
  saved_at timestamptz not null default now() check (isfinite(saved_at)),
  primary key (user_id, recipe_id)
);

-- The planner: dishes by day and meal, one plan for each person.
create table public.week_plans (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  days jsonb not null check (jsonb_typeof(days) = 'object' and octet_length(days::text) <= 8192),
  revision integer not null default 1 check (revision between 1 and 1000000000),
  updated_at timestamptz not null default now()
);

-- A cooking that is under way, so that it goes on from the same step on another device.
create table public.cooking_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  recipe_id text not null check (recipe_id ~ '^[a-z0-9_]{1,64}$'),
  version text not null check (version ~ '^[A-Za-z0-9._-]{1,64}$'),
  state text not null check (state in ('in_progress', 'paused', 'completed', 'abandoned')),
  revision integer not null check (revision between 1 and 1000000000),
  -- The session as the server keeps it (apps/api/store.ts), with its command receipts.
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 131072),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index cooking_sessions_recent on public.cooking_sessions (user_id, updated_at desc);

-- What somebody confirmed that they cooked.
create table public.cooking_history (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  session_id uuid not null,
  recipe_id text not null check (recipe_id ~ '^[a-z0-9_]{1,64}$'),
  version text not null check (version ~ '^[A-Za-z0-9._-]{1,64}$'),
  dish text not null check (dish ~ '^[a-z0-9_]{1,64}$'),
  portions text not null check (portions ~ '^[0-9]{1,3}(\.[0-9]{1,3})?$'),
  completed_at timestamptz not null default now() check (isfinite(completed_at)),
  primary key (user_id, id),
  unique (user_id, session_id)
);
create index cooking_history_recent on public.cooking_history (user_id, completed_at desc);

-- Nobody has any right until it is given below. That holds for guests altogether.
revoke all on public.hearts, public.week_plans, public.cooking_sessions, public.cooking_history
  from public, anon, authenticated;
alter table public.hearts enable row level security;
alter table public.week_plans enable row level security;
alter table public.cooking_sessions enable row level security;
alter table public.cooking_history enable row level security;

-- recipe_id is among them only because the Data API writes every column it was sent when a dish is
-- hearted twice. The policies below keep the row with its person.
grant select, insert, update (recipe_id, version, dish, saved_at), delete on public.hearts to authenticated;
grant select, insert, update (days, revision), delete on public.week_plans to authenticated;
grant select, insert, update (state, revision, data), delete on public.cooking_sessions to authenticated;
-- A finished cooking is never changed, only taken away. finish_cooking() alone writes one.
grant select, delete on public.cooking_history to authenticated;

create policy "own hearts are read" on public.hearts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own hearts are given" on public.hearts for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own hearts are changed" on public.hearts for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own hearts are taken back" on public.hearts for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "own plan is read" on public.week_plans for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own plan is made" on public.week_plans for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own plan is changed" on public.week_plans for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own plan is removed" on public.week_plans for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "own cooking is read" on public.cooking_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own cooking is begun" on public.cooking_sessions for insert to authenticated
  with check ((select auth.uid()) = user_id and state in ('in_progress', 'paused'));
create policy "own cooking goes on" on public.cooking_sessions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own cooking is removed" on public.cooking_sessions for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "own meals are read" on public.cooking_history for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own meals are removed" on public.cooking_history for delete to authenticated
  using ((select auth.uid()) = user_id);

-- An account without a name would be a guest with a key. Kucino does not offer them, and should
-- anonymous sign-in ever be turned on in the dashboard, they still get nothing here.
create policy "named people only" on public.hearts as restrictive to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);
create policy "named people only" on public.week_plans as restrictive to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);
create policy "named people only" on public.cooking_sessions as restrictive to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);
create policy "named people only" on public.cooking_history as restrictive to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

-- Two devices may write at once. The second has to look again instead of writing over the first.
create function private.next_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.revision is distinct from old.revision + 1 then
    raise exception 'revision_conflict' using errcode = 'PT409';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger week_plans_revision before update on public.week_plans
  for each row execute function private.next_revision();
create trigger cooking_sessions_revision before update on public.cooking_sessions
  for each row execute function private.next_revision();

create function private.still_cooking() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.state in ('completed', 'abandoned') then
    raise exception 'terminal_conflict' using errcode = 'PT409';
  end if;
  -- A cooking that is finished has a meal in the history: both are written by finish_cooking().
  if new.state = 'completed' and current_user = 'authenticated' then
    raise exception 'finish_instead' using errcode = 'PT409';
  end if;
  return new;
end $$;
create trigger cooking_sessions_open before update on public.cooking_sessions
  for each row execute function private.still_cooking();

-- Finishing and logging the meal are one step, and the same request gives the same answer however
-- often it is sent. A meal that was taken away since is not logged again.
create function private.finish_cooking(session uuid, meal uuid, dish text, portions text, data jsonb, cooked_at timestamptz)
returns setof public.cooking_history
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s public.cooking_sessions;
begin
  if me is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'sign_in' using errcode = 'PT401';
  end if;
  if cooked_at is null or cooked_at > now() + interval '5 minutes' or cooked_at < now() - interval '1 year' then
    raise exception 'wrong_time' using errcode = 'PT422';
  end if;
  select * into s from public.cooking_sessions c where c.user_id = me and c.id = finish_cooking.session for update;
  if not found then
    raise exception 'no_such_cooking' using errcode = 'PT404';
  end if;
  if s.state <> 'completed' then
    update public.cooking_sessions c set state = 'completed', revision = s.revision + 1, data = finish_cooking.data
      where c.user_id = me and c.id = s.id;
    insert into public.cooking_history (user_id, id, session_id, recipe_id, version, dish, portions, completed_at)
      values (me, meal, s.id, s.recipe_id, s.version, finish_cooking.dish, finish_cooking.portions, cooked_at);
  end if;
  return query select h.* from public.cooking_history h where h.user_id = me and h.session_id = s.id;
end $$;

-- The database is free and small, so one person cannot fill it. No honest cook meets these numbers.
-- Counted after the whole statement, so many rows at once cannot slip by, and one person's writes
-- wait for each other, so many statements at once cannot either. A migration that fills in rows for
-- thousands of people has to disable these three triggers meanwhile: each person takes a lock.
create function private.room_for_more() returns trigger
language plpgsql set search_path = '' as $$
declare
  person uuid;
  held bigint;
begin
  for person in select distinct a.user_id from added a loop
    perform pg_advisory_xact_lock(hashtextextended(tg_table_name || person::text, 0));
    execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into held using person;
    if held > tg_argv[0]::bigint then
      raise exception 'too_many' using errcode = 'PT422';
    end if;
  end loop;
  return null;
end $$;
create trigger hearts_room after insert on public.hearts
  referencing new table as added for each statement execute function private.room_for_more('1000');
create trigger cooking_sessions_room after insert on public.cooking_sessions
  referencing new table as added for each statement execute function private.room_for_more('30');
create trigger cooking_history_room after insert on public.cooking_history
  referencing new table as added for each statement execute function private.room_for_more('5000');

-- Thirty cookings under way, not thirty in a lifetime: of those that ended, the newest ten stay.
-- The meal itself is in the history. (By its name this runs before cooking_sessions_room.)
create function private.forget_old_cookings() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.cooking_sessions c using (
    select o.user_id, o.id, row_number() over (partition by o.user_id order by o.updated_at desc, o.id) as place
    from public.cooking_sessions o
    where o.state in ('completed', 'abandoned') and o.user_id in (select a.user_id from added a)
  ) past where past.place > 10 and c.user_id = past.user_id and c.id = past.id;
  return null;
end $$;
create trigger cooking_sessions_forget after insert on public.cooking_sessions
  referencing new table as added for each statement execute function private.forget_old_cookings();

-- Every rewrite leaves its old copy behind for a while, so writing over and over could fill the
-- database too. One person may write 32 MiB of cooking an hour.
create table private.written (
  user_id uuid primary key references auth.users (id) on delete cascade,
  hour timestamptz not null,
  bytes bigint not null
);
alter table private.written enable row level security;
revoke all on private.written from public, anon, authenticated;
create function private.count_writing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  spent bigint;
begin
  insert into private.written as w (user_id, hour, bytes)
    values (new.user_id, date_trunc('hour', now()), octet_length(new.data::text))
    on conflict (user_id) do update set hour = excluded.hour,
      bytes = case when w.hour = excluded.hour then w.bytes else 0 end + excluded.bytes
    returning w.bytes into spent;
  if spent > 33554432 then
    raise exception 'too_much_writing' using errcode = 'PT429';
  end if;
  return new;
end $$;
create trigger cooking_sessions_writing before insert or update on public.cooking_sessions
  for each row execute function private.count_writing();

-- The Data API can answer with Postgres' own estimate of a count, which is made from everybody's
-- rows and knows no row level security. Without statistics there is nothing to estimate from. The
-- keys still find a person's rows.
do $$
declare
  one record;
begin
  for one in select c.table_name, c.column_name from information_schema.columns c
    where c.table_schema = 'public'
      and c.table_name in ('hearts', 'week_plans', 'cooking_sessions', 'cooking_history') loop
    execute format('alter table public.%I alter column %I set statistics 0', one.table_name, one.column_name);
  end loop;
end $$;

-- How many people love a dish is not said here yet. Counted live it would tell about single people,
-- so it comes in a migration of its own, from numbers taken once a day.

-- "Delete my account": the person themselves, and through the references every row above.
create function private.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign_in' using errcode = 'PT401';
  end if;
  delete from auth.users where id = me;
end $$;

-- What the app calls. These run with the caller's own rights and only pass the call on.
create function public.finish_cooking(session uuid, meal uuid, dish text, portions text, data jsonb,
  cooked_at timestamptz default now())
returns setof public.cooking_history
language sql security invoker set search_path = '' as $$
  select * from private.finish_cooking(session, meal, dish, portions, data, cooked_at)
$$;
create function public.delete_my_account() returns void
language sql security invoker set search_path = '' as $$ select private.delete_account() $$;

-- A guest may call nothing.
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.finish_cooking(uuid, uuid, text, text, jsonb, timestamptz), public.delete_my_account()
  from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.finish_cooking(uuid, uuid, text, text, jsonb, timestamptz),
  public.finish_cooking(uuid, uuid, text, text, jsonb, timestamptz), private.delete_account(), public.delete_my_account()
  to authenticated;
