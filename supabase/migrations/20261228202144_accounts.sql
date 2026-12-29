-- What a signed-in person keeps in Kucino. A guest's things stay on the guest's own device.
--
-- Every table belongs to one person and is locked to them by row level security. The app needs only
-- the publishable key: no secret key exists anywhere in Kucino. Allergies and how somebody eats are
-- never sent here. Deleting the account deletes every row (on delete cascade).

create schema if not exists private;
revoke all on schema private from public;
-- Tables, sequences and functions that a later migration adds to the public schema are closed to
-- guests and to signed-in people until that migration opens them. That holds for what the role
-- running this file makes, not for what another role makes (the dashboard's own), and not for
-- another schema: one that the Data API is shown later has to close its own things.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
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
  -- Seven days of four meals with the longest names are 2.4 kB.
  days jsonb not null check (jsonb_typeof(days) = 'object' and octet_length(days::text) <= 4096),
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
  revision integer not null default 1 check (revision between 1 and 1000000000),
  -- The session as the server keeps it (apps/api/store.ts), with its command receipts. The biggest
  -- recipe of today is 16 kB of it.
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 65536),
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

-- Column by column: whose a row is, when it was written and its first revision are never the
-- person's to say. recipe_id may be updated only because the Data API writes every column it was
-- sent when a dish is hearted twice. The policies below keep the row with its person.
grant select, delete on public.hearts, public.week_plans, public.cooking_sessions to authenticated;
grant insert (recipe_id, version, dish, saved_at), update (recipe_id, version, dish, saved_at)
  on public.hearts to authenticated;
grant insert (days), update (days, revision) on public.week_plans to authenticated;
grant insert (id, recipe_id, version, state, data), update (state, revision, data)
  on public.cooking_sessions to authenticated;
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
-- often it is sent. A meal that was taken away since is not logged again, as long as its cooking is
-- kept. Somebody who removes the cooking too and begins one with the same id has begun a new
-- cooking: it can be finished, and there is never more than one meal for an id. A thousand meals
-- are kept.
--
-- The history has no allowance of its own, so a finish that is refused must not have written its
-- meal first: a meal or a cooking that is logged already is looked for, not run into, the meal is
-- counted as tried (below) before anything is written, and the cooking is written first, because
-- its own trigger refuses before it writes. What the history's own checks would refuse in a meal
-- (no id, a dish or portions that are not written as they must be) is refused at the top for the
-- same reason, in the same words. After that only the cooking can still be refused: its trigger
-- does so before it writes, and its checks (data that is no object, or too long) before the row
-- is put down.
--
-- A year is told in hours: "1 year" before now is not the same moment in every time zone, and the
-- Data API lets the caller choose the time zone of a request.
--
-- The person's row is taken first, here and in every write (count_writing below): "delete my
-- account" takes the person and then their rows, and a write that took a row and then asked for
-- the person met it in a deadlock. That needs the right to update auth.users, see the end.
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
  if cooked_at is null or cooked_at > now() + interval '5 minutes' or cooked_at < now() - interval '8760 hours' then
    raise exception 'wrong_time' using errcode = 'PT422';
  end if;
  if meal is null or (finish_cooking.dish ~ '^[a-z0-9_]{1,64}$'
      and finish_cooking.portions ~ '^[0-9]{1,3}(\.[0-9]{1,3})?$') is not true then
    raise exception 'wrong_meal' using errcode = '23514';
  end if;
  perform from auth.users u where u.id = me for key share;
  if not found then
    raise exception 'no_such_cooking' using errcode = 'PT404';
  end if;
  select * into s from public.cooking_sessions c where c.user_id = me and c.id = finish_cooking.session for update;
  if not found then
    raise exception 'no_such_cooking' using errcode = 'PT404';
  end if;
  if s.state <> 'completed' then
    perform pg_advisory_xact_lock(hashtextextended('meals' || me::text, 0));
    if (select count(*) from public.cooking_history h where h.user_id = me) >= 1000 then
      raise exception 'too_many' using errcode = 'PT422';
    end if;
    if exists (select from public.cooking_history h
        where h.user_id = me and (h.id = finish_cooking.meal or h.session_id = s.id)) then
      raise exception 'logged_before' using errcode = '23505';
    end if;
    if private.count_trying(me, 2) > 65536 then
      raise exception 'too_much_writing' using errcode = 'PT429';
    end if;
    update public.cooking_sessions c set state = 'completed', revision = s.revision + 1, data = finish_cooking.data
      where c.user_id = me and c.id = s.id;
    insert into public.cooking_history (user_id, id, session_id, recipe_id, version, dish, portions, completed_at)
      values (me, meal, s.id, s.recipe_id, s.version, finish_cooking.dish, finish_cooking.portions, cooked_at);
  end if;
  return query select h.* from public.cooking_history h where h.user_id = me and h.session_id = s.id;
end $$;

-- The database is free and small, so one person cannot fill it. No honest cook meets these numbers.
--
-- Every write leaves its old copy behind for a while, so writing over and over could fill the
-- database as well as keeping much. One person has ONE allowance for an hour, 16 MiB, and every row
-- put into or changed in the three tables takes its size and 1 kB from it, so that many small
-- writes count too. (A heart given twice counts twice.) A cook who moves six long recipes step by
-- step in an hour uses about half of it.
create table private.written (
  user_id uuid primary key references auth.users (id) on delete cascade,
  hour timestamptz not null,
  spent bigint not null
);
alter table private.written enable row level security;
revoke all on private.written from public, anon, authenticated;

-- The allowance above is counted in the statement it bounds, so it only counts what is KEPT. A
-- caller can have a write undone after it passed every check: the Data API undoes the statement
-- when its answer cannot be made (a name asked for as a number is enough). The row was written, the
-- allowance is undone with it, and what was written stays behind until it is tidied: 26,603 such
-- cookings in a minute were 1.8 GB.
--
-- So every write that is TRIED is counted a second time, by something a database never undoes: a
-- sequence. One for each person would be 8 kB for each account, so there are 512 for everybody, and
-- a person counts on two of them, picked by their id (which nobody chooses). The smaller of the two
-- is theirs, and it can only say too much, never too little. It may reach 32 MiB in an hour: twice
-- the allowance, so that people who share a sequence do not meet it by cooking.
--
-- What this costs, in plain numbers. ONE person who fills their two sequences stops another only
-- if that one shares BOTH, one in 65,536. Several accounts add up, because one can fill a victim's
-- first sequence and another the second: n accounts stop (1 - (255/256)^n)^2 of everybody. Worked
-- out with this very hash on 200,000 random ids: 10 accounts stop 0.14 %, 30 stop 1.2 %, 100 stop
-- 10 %, 256 stop 39 %, 600 stop 82 %, for as long as they keep it up (about 250 requests an hour
-- each: a row may be 128 kB when it is counted, 259 halves of a kilobyte, and 65,536 fill a
-- sequence). Honest crowds meet it too: taking one long recipe as 1.4 MB, 3,000 people who all cook
-- in one hour are not refused, of 4,000 one in 200 is, of 5,000 one in ten, of 6,000 four in ten.
-- More sequences move these numbers (the accounts needed grow with the sequences on each side) at
-- 8 kB each. What keeps many accounts from being made is not here: it is the project's limit on
-- mail and on signing up, and a captcha if the owner turns one on.
-- A sequence holds the hour (times 2^32) and what was tried in it, in halves of a kilobyte: the
-- size of each row and 1 kB as above, rounded up.
do $$
begin
  for n in 0..511 loop
    execute format('create sequence private.tried_%s as bigint minvalue 1', n);
  end loop;
end $$;
revoke all on all sequences in schema private from public, anon, authenticated;

create function private.count_trying(who uuid, halves int) returns bigint
language plpgsql set search_path = '' as $$
declare
  hour bigint := floor(extract(epoch from now()) / 3600)::bigint * 4294967296;
  place bytea := sha256(uuid_send(who));
  counter regclass;
  reached bigint;
  least_reached bigint;
begin
  for side in 0..1 loop
    counter := format('private.tried_%s', side * 256 + get_byte(place, side))::regclass;
    select max(nextval(counter)) into reached from generate_series(1, halves);
    if reached < hour then
      -- The first write of an hour. Two at the very same moment may count one of them short.
      perform setval(counter, hour + halves);
      reached := hour + halves;
    end if;
    least_reached := least(least_reached, reached - hour);
  end loop;
  return least_reached;
end $$;

-- A refused statement is undone, and what it had written by then is left behind all the same,
-- uncounted. So everything is refused BEFORE the row is written, and one statement writes one plan,
-- one cooking, or a guest's twenty hearts (given twice: forty). Rows beyond that are left out, not
-- refused, and the answer of the Data API has fewer rows.
--   0. A row bigger than 128 kB: no table takes one (the biggest, a cooking, holds 64 kB of text),
--      and each table's own check would refuse it, but only after this trigger had counted it as
--      tried with its whole size: two requests of 15 MB filled a person's two sequences. Refused
--      here in the words of that check, before anything is counted.
--   1. A row that is not the caller's, or whose person is gone: refused in the words of row level
--      security, whoever else exists and however much they wrote. The person's row is held from
--      before the statement touches its first row until it ends, so that "delete my account"
--      waits for a write, or the write for it, and neither holds what the other wants.
--   2. The allowance. Taking from it also makes one person's writes wait for each other, so the
--      counts below cannot be raced. Its hour is the hour in UTC, said so: cut off in the time
--      zone of the request, which the caller may choose (Prefer: timezone), half an hour off was
--      a new hour with nothing spent in it.
--   3. Room: 500 hearts (there are 340 dishes), ten cookings under way, one plan.
--   4. What was tried this hour, kept or not (above).
-- A migration that fills in rows for other people has to disable these triggers meanwhile.
create function private.count_writing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mark text := 'kucino.' || tg_table_name;
  total bigint;
begin
  if tg_level = 'STATEMENT' then
    perform set_config(mark, '0', true);
    -- Before any row: an update holds its row by the time the row's own trigger runs.
    perform from auth.users u where u.id = me for key share;
    return null;
  end if;
  perform from auth.users u where u.id = me for key share;
  if not found or new.user_id is distinct from me then
    raise exception 'new row violates row-level security policy for table "%"', tg_table_name
      using errcode = '42501';
  end if;
  if pg_column_size(new) > 131072 then
    raise exception 'too_big' using errcode = '23514';
  end if;
  if current_setting(mark)::int >= tg_argv[0]::int then
    return null;
  end if;
  perform set_config(mark, (current_setting(mark)::int + 1)::text, true);
  insert into private.written as w (user_id, hour, spent)
    values (me, date_trunc('hour', now(), 'UTC'), 1024 + pg_column_size(new))
    on conflict (user_id) do update set hour = excluded.hour,
      spent = case when w.hour = excluded.hour then w.spent else 0 end + excluded.spent
    returning w.spent into total;
  if total > 16777216 then
    raise exception 'too_much_writing' using errcode = 'PT429';
  end if;
  if tg_op = 'UPDATE' then
    null;
  elsif tg_table_name = 'hearts' then
    if (select count(*) from public.hearts h where h.user_id = me and h.recipe_id <> new.recipe_id) >= 500 then
      raise exception 'too_many' using errcode = 'PT422';
    end if;
  elsif tg_table_name = 'week_plans' then
    if exists (select from public.week_plans p where p.user_id = me) then
      raise exception 'made_before' using errcode = '23505';
    end if;
  elsif exists (select from public.cooking_sessions c where c.user_id = me and c.id = new.id) then
    raise exception 'begun_before' using errcode = '23505';
  elsif (select count(*) from public.cooking_sessions c
      where c.user_id = me and c.state in ('in_progress', 'paused')) >= 10 then
    raise exception 'too_many' using errcode = 'PT422';
  end if;
  -- Last, so that only a row which is about to be written counts as tried.
  if private.count_trying(me, 3 + pg_column_size(new) / 512) > 65536 then
    raise exception 'too_much_writing' using errcode = 'PT429';
  end if;
  return new;
end $$;
-- By their names these run before the other triggers of a table.
create trigger hearts_allowance before insert or update on public.hearts
  for each row execute function private.count_writing('40');
create trigger week_plans_allowance before insert or update on public.week_plans
  for each row execute function private.count_writing('1');
create trigger cooking_sessions_allowance before insert or update on public.cooking_sessions
  for each row execute function private.count_writing('1');
create trigger hearts_statement before insert or update on public.hearts
  for each statement execute function private.count_writing();
create trigger week_plans_statement before insert or update on public.week_plans
  for each statement execute function private.count_writing();
create trigger cooking_sessions_statement before insert or update on public.cooking_sessions
  for each statement execute function private.count_writing();

-- Taking rows away holds the person's row first as well. "Erase" takes all hearts in one statement
-- and "delete my account" takes them through the references, each in the order its plan gives, and
-- two orders met in a deadlock (40P01). With the person held first, one waits for the other. In
-- the deletion of an account itself the person is gone already and nothing is held.
create function private.hold_person() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform from auth.users u where u.id = auth.uid() for key share;
  return null;
end $$;
create trigger hearts_person before delete on public.hearts
  for each statement execute function private.hold_person();
create trigger week_plans_person before delete on public.week_plans
  for each statement execute function private.hold_person();
create trigger cooking_sessions_person before delete on public.cooking_sessions
  for each statement execute function private.hold_person();
create trigger cooking_history_person before delete on public.cooking_history
  for each statement execute function private.hold_person();

-- Of the cookings that ended, the newest ten stay, so that a late request still finds its answer.
-- The meal itself is in the history.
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
create trigger cooking_sessions_forget_ended after update on public.cooking_sessions
  referencing new table as added for each statement execute function private.forget_old_cookings();

-- Postgres keeps numbers about everybody's rows that know no row level security: which values are
-- common in a column, and how big a table is. The first are not kept here at all. The second cannot
-- be hidden: asked for an estimated count, the Data API answers with a number that grows with the
-- hearts, plans, cookings and meals of all people together. How many there are in all is not secret.
-- Nothing in it tells about one person or one dish.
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

-- Holding a person's row (for key share) asks for the right to update auth.users, and deleting an
-- account for the right to delete from it. Whoever runs this owns the functions above: better to
-- stop here than to have every write refused later.
do $$
begin
  if not has_table_privilege(current_user, 'auth.users', 'update')
      or not has_table_privilege(current_user, 'auth.users', 'delete') then
    raise exception 'the owner of these functions may not update and delete auth.users';
  end if;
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
