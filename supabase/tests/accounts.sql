-- Every promise of the accounts tables, tried as the people who would break it. Ends in a rollback,
-- so it leaves nothing behind. Run by tests/storage/accounts.test.ts on a throwaway Postgres.
begin;
create schema probe;
create function probe.act(who text, person uuid default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when person is null then '' else json_build_object('sub', person, 'role', who)::text end, true);
  execute format('set local role %I', who);
end $$;
create function probe.refused(what text, statement text, code text) returns void language plpgsql as $$
declare
  got text;
begin
  begin
    execute statement;
    got := 'nothing';
  exception when others then
    got := sqlstate;
  end;
  if got <> code then raise exception 'NOT REFUSED: % (wanted %, got %)', what, code, got; end if;
end $$;
create function probe.same(what text, got bigint, wanted bigint) returns void language plpgsql as $$
begin
  if got is distinct from wanted then raise exception 'WRONG: % (wanted %, got %)', what, wanted, got; end if;
end $$;
-- Writes the same thing over and over ($1 counts from 1) until the allowance refuses it, and says
-- how often it went well.
create function probe.until_refused(statement text) returns bigint language plpgsql as $$
begin
  for n in 1..1000 loop
    begin
      execute statement using n;
    exception when sqlstate 'PT429' then
      return n - 1;
    end;
  end loop;
  return 1000;
end $$;
-- One statement each, as the Data API sends them ($1 counts from 1).
create function probe.times(count int, statement text) returns void language plpgsql as $$
begin
  for n in 1..count loop
    execute statement using n;
  end loop;
end $$;
grant usage on schema probe to anon, authenticated, owner_like;

insert into auth.users (id, email)
select ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'person' || n || '@example.test'
from generate_series(1, 4) n;
\set ana '\'00000000-0000-4000-8000-000000000001\''
\set ben '\'00000000-0000-4000-8000-000000000002\''
\set cia '\'00000000-0000-4000-8000-000000000003\''
\set dan '\'00000000-0000-4000-8000-000000000004\''

-- Ana keeps one of everything.
select probe.act('authenticated', :ana);
insert into public.hearts (recipe_id, version, dish) values ('adobo', '1.0.0', 'adobo'), ('sinigang_beef', '1.0.0', 'sinigang');
insert into public.week_plans (days) values ('{"2026-12-28":{"dinner":"adobo"}}');
insert into public.cooking_sessions (id, recipe_id, version, state, data)
  values ('10000000-0000-4000-8000-000000000001', 'adobo', '1.0.0', 'in_progress', '{}');
select probe.refused('a cooking finished without its meal',
  $$update public.cooking_sessions set state = 'completed', revision = 2$$, 'PT409');
select probe.refused('a cooking born finished', $$insert into public.cooking_sessions (id, recipe_id, version, state, data)
  values ('10000000-0000-4000-8000-000000000009', 'adobo', '1.0.0', 'completed', '{}')$$, '42501');
-- When a row was written and its first revision are not the person's to say.
select probe.refused('a cooking dated for ever', $$insert into public.cooking_sessions (id, recipe_id, version, state, data, updated_at)
  values ('10000000-0000-4000-8000-000000000009', 'adobo', '1.0.0', 'paused', '{}', 'infinity')$$, '42501');
select probe.refused('a cooking born at a late revision', $$insert into public.cooking_sessions (id, recipe_id, version, state, data, revision)
  values ('10000000-0000-4000-8000-000000000009', 'adobo', '1.0.0', 'paused', '{}', 7)$$, '42501');
select probe.refused('a plan that can never be written again',
  $$insert into public.week_plans (days, revision) values ('{}', 999999999)$$, '42501');
select probe.refused('a plan dated by hand',
  $$insert into public.week_plans (days, updated_at) values ('{}', '9999-01-01')$$, '42501');
select probe.same('both begin at revision 1, now', (select count(*) from public.week_plans where revision = 1
  and updated_at = now()) + (select count(*) from public.cooking_sessions where revision = 1 and updated_at = now()), 2);
select probe.refused('a meal without a cooking', $$insert into public.cooking_history
  (id, session_id, recipe_id, version, dish, portions) values ('20000000-0000-4000-8000-000000000009',
  '10000000-0000-4000-8000-000000000009', 'adobo', '1.0.0', 'adobo', '4')$$, '42501');
select probe.refused('a meal of tomorrow', $$select public.finish_cooking('10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001', 'adobo', '4', '{}', now() + interval '1 day')$$, 'PT422');
-- The same finish three times, once with another meal and other portions: one meal, always the same.
select probe.same('finishing logs one meal', (select count(*) from public.finish_cooking(
  '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'adobo', '4', '{"done":true}')
  where id = '20000000-0000-4000-8000-000000000001'), 1);
select probe.same('finishing again answers the same', (select count(*) from public.finish_cooking(
  '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 'adobo', '9', '{}')
  where id = '20000000-0000-4000-8000-000000000001' and portions = '4'), 1);
select probe.same('and the cooking is finished once', (select revision from public.cooking_sessions
  where state = 'completed' and data = '{"done":true}'), 2);
select probe.same('Ana sees her hearts', (select count(*) from public.hearts), 2);

-- Ben can reach none of it, by any road.
select probe.act('authenticated', :ben);
select probe.same('Ben sees no heart', (select count(*) from public.hearts), 0);
select probe.same('Ben sees no plan', (select count(*) from public.week_plans), 0);
select probe.same('Ben sees no cooking', (select count(*) from public.cooking_sessions), 0);
select probe.same('Ben sees no meal', (select count(*) from public.cooking_history), 0);
with gone as (delete from public.hearts returning 1), plans as (delete from public.week_plans returning 1),
  cooking as (update public.cooking_sessions set state = 'abandoned', revision = 2 returning 1),
  meals as (delete from public.cooking_history returning 1)
select probe.same('Ben changes nothing of Ana',
  (select count(*) from gone) + (select count(*) from plans) + (select count(*) from cooking) + (select count(*) from meals), 0);
select probe.refused('a heart in Ana''s name', $$insert into public.hearts (user_id, recipe_id, version, dish)
  values ('00000000-0000-4000-8000-000000000001', 'kare', '1.0.0', 'kare')$$, '42501');
select probe.refused('a plan in Ana''s name', $$insert into public.week_plans (user_id, days)
  values ('00000000-0000-4000-8000-000000000001', '{}') on conflict (user_id) do update set days = excluded.days$$, '42501');
insert into public.hearts (recipe_id, version, dish) values ('adobo', '1.0.0', 'adobo');
select probe.refused('a heart handed to Ana', $$update public.hearts
  set user_id = '00000000-0000-4000-8000-000000000001'$$, '42501');
select probe.refused('the list of people', 'select * from auth.sessions', '42501');
select probe.refused('Ana''s cooking finished by Ben', $$select public.finish_cooking('10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000003', 'adobo', '4', '{}')$$, 'PT404');
select probe.refused('who wrote how much', 'select * from private.written', '42501');
select probe.refused('who tried how much', 'select last_value from private.tried_0', '42501');
select probe.refused('a counter moved by hand', $$select nextval('private.tried_0')$$, '42501');
select probe.refused('a counter put back by hand', $$select setval('private.tried_0', 1)$$, '42501');
select probe.refused('counting in another name', $$select private.count_trying('00000000-0000-4000-8000-000000000001', 1)$$, '42501');
select probe.refused('a cooking in Ana''s name', $$insert into public.cooking_sessions (user_id, id, recipe_id, version, state, data)
  values ('00000000-0000-4000-8000-000000000001', md5('b')::uuid, 'adobo', '1', 'paused', '{}')$$, '42501');
select probe.refused('a cooking in nobody''s name', $$insert into public.cooking_sessions (user_id, id, recipe_id, version, state, data)
  values ('00000000-0000-4000-8000-00000000000f', md5('b')::uuid, 'adobo', '1', 'paused', '{}')$$, '42501');
-- The counter of writing runs with the owner's rights, so it has to refuse by itself, and in the
-- same way for a person who exists and one who does not. The owner's role meets no other lock.
select probe.act('owner_like', :ben);
select probe.refused('the counter counts for Ana', $$insert into public.cooking_sessions (user_id, id, recipe_id, version, state, data)
  values ('00000000-0000-4000-8000-000000000001', md5('b')::uuid, 'adobo', '1', 'paused', '{}')$$, '42501');
select probe.refused('the counter counts for nobody', $$insert into public.hearts (user_id, recipe_id, version, dish)
  values ('00000000-0000-4000-8000-00000000000f', 'kare', '1', 'kare')$$, '42501');
select probe.refused('the counter counts a plan for nobody', $$insert into public.week_plans (user_id, days)
  values ('00000000-0000-4000-8000-00000000000f', '{}')$$, '42501');

-- A guest has nothing here.
select probe.act('anon');
select probe.refused('guest reads hearts', 'select * from public.hearts', '42501');
select probe.refused('guest reads plans', 'select * from public.week_plans', '42501');
select probe.refused('guest reads cooking', 'select * from public.cooking_sessions', '42501');
select probe.refused('guest reads meals', 'select * from public.cooking_history', '42501');
select probe.refused('guest gives a heart', $$insert into public.hearts (user_id, recipe_id, version, dish)
  values ('00000000-0000-4000-8000-000000000001', 'kare', '1.0.0', 'kare')$$, '42501');
select probe.refused('guest deletes an account', 'select public.delete_my_account()', '42501');
select probe.refused('guest deletes an account by the back door', 'select private.delete_account()', '42501');
select probe.refused('guest finishes a cooking', $$select public.finish_cooking('10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000003', 'adobo', '4', '{}')$$, '42501');

-- A heart given twice, as the client library sends it, stays one heart of the same person.
select probe.act('authenticated', :cia);
insert into public.hearts (recipe_id, version, dish)
  values ('adobo', '1.0.0', 'adobo'), ('adobo_beef', '1.0.0', 'adobo');
insert into public.hearts (recipe_id, version, dish) values ('adobo', '1.0.1', 'adobo')
  on conflict (user_id, recipe_id) do update set recipe_id = excluded.recipe_id, version = excluded.version, dish = excluded.dish;
select probe.same('given twice, kept once', (select count(*) from public.hearts), 2);

-- What is kept has a form, an order and a limit.
select probe.act('authenticated', :ana);
select probe.refused('a dish that is no dish', $$insert into public.hearts (recipe_id, version, dish)
  values ('<script>', '1', 'x')$$, '23514');
select probe.refused('a plan too big', $$update public.week_plans
  set revision = 2, days = jsonb_build_object('a', repeat('x', 4100))$$, '23514');
select probe.refused('a plan written over', $$update public.week_plans set days = '{}'$$, 'PT409');
select probe.refused('a finished meal changed', $$update public.cooking_history set portions = '9'$$, '42501');
update public.week_plans set days = '{}', revision = 2;
select probe.refused('a finished cooking reopened',
  $$update public.cooking_sessions set state = 'in_progress', revision = 3$$, 'PT409');
select probe.times(498, $$insert into public.hearts (recipe_id, version, dish) values ('x' || $1, '1', 'x')$$);
select probe.refused('heart 501', $$insert into public.hearts (recipe_id, version, dish)
  values ('one_more', '1', 'x')$$, 'PT422');
insert into public.hearts (recipe_id, version, dish) values ('x7', '2', 'x')
  on conflict (user_id, recipe_id) do update set version = excluded.version;
select probe.same('one of the 500 is still given again', (select count(*) from public.hearts where version = '2'), 1);
delete from public.hearts where recipe_id ~ '^x[0-9]+$';
-- One statement writes a guest's twenty hearts, twice over. What is beyond is left out, so that a
-- statement which is refused in the end cannot have written much before.
insert into public.hearts (recipe_id, version, dish) select 'y' || n, '1', 'x' from generate_series(1, 2000) n;
select probe.same('of two thousand hearts at once, forty', (select count(*) from public.hearts where recipe_id ~ '^y'), 40);
update public.hearts set version = '3';
select probe.same('and forty are changed at once', (select count(*) from public.hearts where version = '3'), 40);
delete from public.hearts where recipe_id ~ '^y';
insert into public.cooking_sessions (id, recipe_id, version, state, data)
  select md5('two' || n)::uuid, 'adobo', '1.0.0', 'paused', '{}' from generate_series(1, 5) n;
select probe.same('of five cookings at once, one', (select count(*) from public.cooking_sessions where state = 'paused'), 1);
select probe.refused('a cooking begun twice', $$insert into public.cooking_sessions (id, recipe_id, version, state, data)
  values (md5('two1')::uuid, 'adobo', '1.0.0', 'paused', '{}')$$, '23505');
select probe.refused('a second plan', $$insert into public.week_plans (days) values ('{}')$$, '23505');
insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('two2')::uuid, 'adobo', '1.0.0', 'paused', '{}');
update public.cooking_sessions set state = 'abandoned', revision = 2 where state = 'paused';
select probe.same('of two cookings changed at once, one', (select count(*) from public.cooking_sessions where state = 'paused'), 1);
delete from public.cooking_sessions where state in ('paused', 'abandoned');
-- Forty dishes cooked one after another are no trouble. Eleven under way at once are.
do $$
begin
  for n in 1..40 loop
    insert into public.cooking_sessions (id, recipe_id, version, state, data)
      values (md5('done' || n)::uuid, 'adobo', '1.0.0', 'in_progress', '{}');
    perform public.finish_cooking(md5('done' || n)::uuid, md5('meal' || n)::uuid, 'adobo', '2', '{}');
  end loop;
end $$;
select probe.same('every meal is remembered', (select count(*) from public.cooking_history), 41);
select probe.same('old cookings go', (select count(*) from public.cooking_sessions where state = 'completed'), 10);
-- The ten that ended do not take the room of the ten under way.
select probe.times(10, $$insert into public.cooking_sessions (id, recipe_id, version, state, data)
  values (md5('open' || $1)::uuid, 'adobo', '1.0.0', 'paused', '{}')$$);
select probe.refused('eleven cookings at once', $$insert into public.cooking_sessions
  (id, recipe_id, version, state, data) values (md5('open11')::uuid, 'adobo', '1.0.0', 'paused', '{}')$$, 'PT422');
-- Ended in another way than by finishing, old cookings go as well.
update public.cooking_sessions set state = 'abandoned', revision = 2 where id = md5('open10')::uuid;
select probe.same('ten ended are kept, however they ended',
  (select count(*) from public.cooking_sessions where state in ('completed', 'abandoned')), 10);
-- A cooking removed and begun again under its old id is a new cooking, and its id has one meal.
delete from public.cooking_sessions where id = md5('done39')::uuid;
insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('done39')::uuid, 'adobo', '1.0.0', 'paused', '{}');
select probe.refused('a second meal for one cooking', $$select public.finish_cooking(md5('done39')::uuid,
  md5('again')::uuid, 'adobo', '2', '{}')$$, '23505');
delete from public.cooking_sessions where id = md5('done39')::uuid;
select probe.same('still one meal each', (select count(*) from public.cooking_history), 41);
-- A thousand meals are kept, and no more.
reset role;
insert into public.cooking_history (user_id, id, session_id, recipe_id, version, dish, portions)
  select :ana, md5('m' || n)::uuid, md5('s' || n)::uuid, 'adobo', '1', 'adobo', '2' from generate_series(1, 959) n;
select probe.act('authenticated', :ana);
insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('late')::uuid, 'adobo', '1.0.0', 'paused', '{}');
select probe.refused('meal 1001', $$select public.finish_cooking(md5('late')::uuid, md5('meal1001')::uuid, 'adobo', '2', '{}')$$, 'PT422');
delete from public.cooking_sessions where id = md5('late')::uuid;
-- A meal taken away stays away, also when the old request comes once more.
delete from public.cooking_history where id = '20000000-0000-4000-8000-000000000001';
select probe.same('not logged again', (select count(*) from public.finish_cooking(md5('done40')::uuid,
  md5('meal40')::uuid, 'adobo', '2', '{}')), 1);
delete from public.cooking_history where id = md5('meal40')::uuid;
select probe.same('taken away for good', (select count(*) from public.finish_cooking(md5('done40')::uuid,
  md5('meal40')::uuid, 'adobo', '2', '{}')), 0);
-- Writing one cooking over and over stops before it fills the database.
select probe.refused('a cooking too big', $$update public.cooking_sessions set revision = 2,
  data = jsonb_build_object('a', repeat('x', 66000)) where id = md5('open1')::uuid$$, '23514');
select probe.same('writing a cooking without end stops within the allowance', (probe.until_refused(
  $$update public.cooking_sessions set revision = $1 + 1, data = jsonb_build_object('a', repeat('x', 60000))
  where id = md5('open1')::uuid$$) between 200 and 275)::int, 1);
-- It is ONE allowance: what the cooking left of it is all there is for the plan, then for hearts.
select probe.same('little is left for the plan', (probe.until_refused($$update public.week_plans
  set revision = revision + 1, days = jsonb_build_object('a', repeat('x', 4000 + 0 * $1))$$) <= 12)::int, 1);
select probe.same('less for hearts', (probe.until_refused($$insert into public.hearts (recipe_id, version, dish)
  values ('z' || $1, '1', 'x')$$) <= 5)::int, 1);
select probe.refused('then no heart', $$update public.hearts set saved_at = now() where recipe_id = 'adobo'$$, 'PT429');
select probe.refused('no plan', $$update public.week_plans set revision = revision + 1, days = '{}'$$, 'PT429');
select probe.refused('and no cooking', $$update public.cooking_sessions set revision = revision + 1, data = '{}'
  where id = md5('open1')::uuid$$, 'PT429');
-- That Ana has written all she may this hour is nobody else's to learn.
select probe.act('owner_like', :ben);
select probe.refused('the counter tells of Ana', $$insert into public.cooking_sessions (user_id, id, recipe_id, version, state, data)
  values ('00000000-0000-4000-8000-000000000001', md5('b')::uuid, 'adobo', '1', 'paused', jsonb_build_object('a', repeat('x', 60000)))$$, '42501');
-- The next hour she writes again.
reset role;
update private.written set hour = hour - interval '1 hour' where user_id = :ana;
-- (The count of what was tried is by the clock alone, and a test cannot wait an hour.)
select probe.same('every counter is put back', (select count(setval(c.oid, 1)) from pg_class c
  where c.relnamespace = 'private'::regnamespace and c.relkind = 'S' and c.relname ~ '^tried_'), 512);
select probe.act('authenticated', :ana);
update public.hearts set saved_at = now() where recipe_id = 'adobo';
reset role;
select probe.same('the new hour begins at nothing', (select count(*) from private.written
  where user_id = :ana and hour = date_trunc('hour', now(), 'UTC') and spent between 1024 and 2048), 1);
select probe.act('authenticated', :ana);

-- Somebody whose account is gone, with a token that still lives for an hour, writes nothing.
select probe.act('authenticated', '00000000-0000-4000-8000-00000000000f');
select probe.refused('a heart of nobody', $$insert into public.hearts (recipe_id, version, dish)
  values ('kare', '1.0.0', 'kare')$$, '42501');
select probe.refused('a cooking of nobody', $$insert into public.cooking_sessions (id, recipe_id, version, state, data)
  values (md5('n')::uuid, 'adobo', '1', 'paused', '{}')$$, '42501');
select probe.refused('a plan of nobody', $$insert into public.week_plans (days) values ('{}')$$, '42501');

-- An account without a name (anonymous sign-in, should it ever be turned on) is a guest.
select set_config('request.jwt.claims', json_build_object('sub', :dan, 'role', 'authenticated', 'is_anonymous', true)::text, true);
select probe.refused('a nameless account gives a heart', $$insert into public.hearts (recipe_id, version, dish)
  values ('kare', '1.0.0', 'kare')$$, '42501');
select probe.act('authenticated', :ana);

-- Deleting an account takes everything of that person, and nothing of anybody else.
select public.delete_my_account();
reset role;
select probe.same('nothing of Ana is left', (select count(*) from private.written where user_id = :ana) +
  (select count(*) from auth.users where id = :ana) + (select count(*) from public.hearts where user_id = :ana)
  + (select count(*) from public.week_plans where user_id = :ana)
  + (select count(*) from public.cooking_sessions where user_id = :ana)
  + (select count(*) from public.cooking_history where user_id = :ana), 0);
select probe.same('the others are still there', (select count(*) from auth.users
  where id in (:ben, :cia, :dan)), 3);
select probe.same('and their hearts', (select count(*) from public.hearts), 3);

-- Nothing in the open schema is without its lock, whatever is added later.
select probe.same('every table is locked', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0);
select probe.same('no function in the open schema runs with more rights than its caller',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef), 0);
select probe.same('guests hold no right on any table', (select count(*) from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'PUBLIC')), 0);
-- The four of the shop do nothing for a guest who has not its secret (supabase/tests/shop.sql).
select probe.same('guests may read the settings, knock at the shop, and call nothing else', (select count(*) from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')
    and (n.nspname, p.proname) not in (('public', 'kucino_settings'), ('private', 'read_settings'))
    and p.proname not in ('shop_keep', 'shop_find', 'shop_tester', 'shop_proven')), 0);
analyze public.hearts;
select probe.same('no estimate is made from everybody''s rows', (select count(*) from pg_stats where schemaname = 'public'), 0);
-- What a later migration makes is closed until it is opened.
set local role owner_like;
create function private.later() returns int language sql as 'select 1';
create function public.later() returns int language sql as 'select 1';
create table public.later_table (n int);
create sequence public.later_sequence;
reset role;
select probe.same('later things start closed', has_function_privilege('anon', 'private.later()', 'execute')::int
  + has_function_privilege('anon', 'public.later()', 'execute')::int
  + has_table_privilege('authenticated', 'public.later_table', 'select')::int
  + has_sequence_privilege('authenticated', 'public.later_sequence', 'usage')::int
  + has_sequence_privilege('anon', 'public.later_sequence', 'select')::int, 0);
select 'all kept' as promises;
rollback;
