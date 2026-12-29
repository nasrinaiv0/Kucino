-- Every promise of the owner console's tables and functions, tried as each wrong person. Ends in a
-- rollback, so it leaves nothing behind. Run by tests/storage/owner.test.ts on a throwaway Postgres.
begin;
create schema probe;
-- Becomes somebody: the role, and what their token says. `level` and `session` are left out of
-- the token when null, as in a token from before the second factor existed.
create function probe.act(who text, person uuid default null, level text default null, session uuid default null,
  anonymous boolean default false) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when who = 'anon' then '' else jsonb_strip_nulls(jsonb_build_object(
    'sub', person, 'role', who, 'aal', level, 'session_id', session, 'is_anonymous', anonymous))::text end, true);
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
create function probe.same(what text, got anyelement, wanted anyelement) returns void language plpgsql as $$
begin
  if got is distinct from wanted then raise exception 'WRONG: % (wanted %, got %)', what, wanted, got; end if;
end $$;
-- Every call of the console, as whoever is acting now. $1 is Ana, a person.
create function probe.every_call(who text, code text) returns void language plpgsql as $f$
declare
  ana constant text := quote_literal('00000000-0000-4000-8000-000000000001');
  one text;
begin
  foreach one in array array[
    'select * from public.owner_people()',
    format('select * from public.owner_person(%s)', ana),
    format('select * from public.owner_give_plan(%s)', ana),
    format('select * from public.owner_end_plan(%s)', ana),
    format('select public.owner_delete_person(%s, %L)', ana, 'ana@example.test'),
    'select * from public.owner_settings()',
    $$select public.owner_write_settings('parts', '{"chat":false}', 0)$$,
    'select * from public.owner_log()',
    'select * from private.owner_people('''', null, null)',
    format('select * from private.owner_give_plan(%s, null)', ana),
    format('select private.owner_delete_person(%s, %L)', ana, 'ana@example.test'),
    $$select private.owner_write_settings('parts', '{"chat":false}', 0)$$,
    'select * from private.owner_log_read(null)'
  ] loop
    perform probe.refused(who || ': ' || one, one, code);
  end loop;
end $f$;
-- What nobody may do, the right owner included: the tables themselves and the inner functions.
create function probe.closed(who text) returns void language plpgsql as $f$
declare
  one text;
begin
  foreach one in array array[
    'select * from private.owners', 'select * from private.settings', 'select * from private.plans',
    'select * from private.owner_log', 'delete from private.owner_log', 'truncate private.owner_log',
    $$insert into private.owners (user_id) values ('00000000-0000-4000-8000-000000000001')$$,
    $$insert into private.plans (user_id, source) values ('00000000-0000-4000-8000-000000000001', 'apple')$$,
    $$update private.settings set value = '{}'$$,
    $$select private.set_plan('00000000-0000-4000-8000-000000000001', 'apple', null)$$,
    $$select * from private.people('', null, null, null)$$,
    $$select private.owner_new('ana@example.test')$$,
    $$select private.owner_code('ABCD-EFGH-JKLM')$$,
    $$update private.owners set factor = gen_random_uuid()$$,
    'select private.owner_or_refuse()'
  ] loop
    perform probe.refused(who || ': ' || one, one, '42501');
  end loop;
end $f$;
grant usage on schema probe to anon, authenticated, service_role, owner_like;

insert into auth.users (id, email, created_at, last_sign_in_at)
select ('00000000-0000-4000-8000-00000000000' || n)::uuid, name || '@example.test', '2026-12-01T10:00:00Z', '2026-12-20T10:00:00Z'
from unnest(array['ana', 'ben', 'ola', 'ric', 'rem', 'gon']) with ordinality as t (name, n);
-- Somebody who signed in without a name, were that ever switched on: they have no address.
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000007');
\set ana '\'00000000-0000-4000-8000-000000000001\''
\set ben '\'00000000-0000-4000-8000-000000000002\''
\set ola '\'00000000-0000-4000-8000-000000000003\''
\set ric '\'00000000-0000-4000-8000-000000000004\''
\set rem '\'00000000-0000-4000-8000-000000000005\''
\set gon '\'00000000-0000-4000-8000-000000000006\''
\set nameless '\'00000000-0000-4000-8000-000000000007\''
-- Each has a sign-in, named after them. Gon's is ended further down.
insert into auth.sessions (id, user_id)
select ('50000000-0000-4000-8000-00000000000' || n)::uuid, ('00000000-0000-4000-8000-00000000000' || n)::uuid
from generate_series(1, 7) n;
\set s_ana '\'50000000-0000-4000-8000-000000000001\''
\set s_ola '\'50000000-0000-4000-8000-000000000003\''
\set s_ric '\'50000000-0000-4000-8000-000000000004\''
\set s_rem '\'50000000-0000-4000-8000-000000000005\''
\set s_gon '\'50000000-0000-4000-8000-000000000006\''
-- Ola, Ric, Rem and Gon are owners, made as the owner of the project makes them, and each sat
-- down with an authenticator of their own: the project confirmed it and made their sign-in with it.
insert into auth.mfa_factors (id, user_id, status)
select ('60000000-0000-4000-8000-00000000000' || n)::uuid, ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'verified'
from generate_series(3, 6) n;
update auth.sessions set factor_id = ('6' || substr(id::text, 2))::uuid where right(id::text, 1) in ('3', '4', '5', '6');
set local role owner_like;
select private.owner_new('ola@example.test') as ola, private.owner_new('ric@example.test') as ric,
  private.owner_new('rem@example.test') as rem, private.owner_new('gon@example.test') as gon \gset code_
reset role;
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select probe.same('Ola sits down', public.owner_seat(:'code_ola'), true);
select probe.act('authenticated', :ric, 'aal2', :s_ric);
select probe.same('Ric sits down', public.owner_seat(:'code_ric'), true);
select probe.act('authenticated', :rem, 'aal2', :s_rem);
select probe.same('Rem sits down', public.owner_seat(:'code_rem'), true);
select probe.act('authenticated', :gon, 'aal2', :s_gon);
select probe.same('Gon sits down', public.owner_seat(:'code_gon'), true);
reset role;

-- Ana keeps two hearts and a meal, to be counted and never named.
select probe.act('authenticated', :ana);
insert into public.hearts (recipe_id, version, dish) values ('adobo', '1.0.0', 'adobo'), ('sinigang_beef', '1.0.0', 'sinigang');
insert into public.cooking_sessions (id, recipe_id, version, state, data)
  values ('10000000-0000-4000-8000-000000000001', 'adobo', '1.0.0', 'in_progress', '{}');
select count(*) from public.finish_cooking('10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001', 'adobo', '4', '{}') \gset ignored_
reset role;

-- 1. A guest: the settings, and nothing else.
select probe.act('anon');
select probe.same('a guest reads the settings, empty so far', public.kucino_settings(), '{}'::jsonb);
select probe.every_call('a guest', '42501');
select probe.closed('a guest');
select probe.refused('a guest: owner_known', 'select public.owner_known()', '42501');
select probe.refused('a guest: owner_begin', $$select public.owner_begin('ABCD-EFGH-JKLM')$$, '42501');
select probe.refused('a guest: owner_seat', $$select public.owner_seat('ABCD-EFGH-JKLM')$$, '42501');
select probe.refused('a guest: my_plan', 'select * from public.my_plan()', '42501');
reset role;

-- 2. A signed-in person, with or without a second factor of their own.
select probe.act('authenticated', :ana, 'aal1', :s_ana);
select probe.every_call('a person', 'PT403');
select probe.closed('a person');
select probe.same('a person is not known as an owner', public.owner_known(), 'none');
select probe.act('authenticated', :ana, 'aal2', :s_ana);
select probe.every_call('a person with a second factor', 'PT403');
reset role;

-- 3. An owner without the second factor: known as an owner, and nothing opens.
select probe.act('authenticated', :ric, 'aal1', :s_ric);
select probe.same('an owner is known before the second factor', public.owner_known(), 'seated');
select probe.every_call('an owner at aal1', 'PT403');
select probe.act('authenticated', :ric, null, :s_ric);
select probe.every_call('an owner whose token says no level', 'PT403');
select probe.act('authenticated', :ric, 'aal3', :s_ric);
select probe.every_call('an owner whose token says a level nobody knows', 'PT403');
reset role;

-- 4. An owner taken off the table: the token is as good as before, and opens nothing.
select probe.act('authenticated', :rem, 'aal2', :s_rem);
select probe.same('still an owner: reads the settings', (select count(*) from public.owner_settings()), 0::bigint);
reset role;
set local role owner_like;
delete from private.owners where user_id = :rem;
reset role;
select probe.act('authenticated', :rem, 'aal2', :s_rem);
select probe.every_call('a removed owner', 'PT403');
select probe.same('a removed owner is not known', public.owner_known(), 'none');
reset role;

-- 5. An owner who signed out, or whose token names another's or no sign-in.
delete from auth.sessions where id = :s_gon;
select probe.act('authenticated', :gon, 'aal2', :s_gon);
select probe.every_call('an owner who signed out', 'PT403');
select probe.act('authenticated', :gon, 'aal2', :s_ola);
select probe.every_call('an owner with another owner''s sign-in', 'PT403');
select probe.act('authenticated', :gon, 'aal2', null);
select probe.every_call('an owner whose token names no sign-in', 'PT403');
reset role;

-- 6. An owner signed in without a name, and a token of the secret key, which names nobody.
set local role owner_like;
insert into private.owners (user_id) values (:nameless);
reset role;
select probe.act('authenticated', :nameless, 'aal2', '50000000-0000-4000-8000-000000000007', true);
select probe.every_call('a nameless owner', 'PT403');
select probe.same('a nameless owner is not known', public.owner_known(), 'none');
select probe.act('service_role');
select probe.every_call('the secret key', '42501');
select probe.closed('the secret key');
select probe.act('authenticated', null, 'aal2', :s_ola);
select probe.every_call('a token that names nobody', 'PT403');
reset role;
-- 6b. Sitting down. Una is made an owner in the SQL editor and is given a set-up code. Until she
-- has shown it together with a code of her own authenticator she is no owner to anybody: not with
-- her password alone, and not with an authenticator that somebody set up at the project directly.
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000008', 'una@example.test'),
  ('00000000-0000-4000-8000-000000000009', 'vic@example.test');
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-4000-8000-00000000000a', 'new@example.test', null);
\set una '\'00000000-0000-4000-8000-000000000008\''
\set vic '\'00000000-0000-4000-8000-000000000009\''
\set s_una '\'50000000-0000-4000-8000-000000000008\''
\set s_thief '\'50000000-0000-4000-8000-0000000000f8\''
\set s_vic '\'50000000-0000-4000-8000-000000000009\''
\set f_una '\'60000000-0000-4000-8000-000000000008\''
\set f_thief '\'60000000-0000-4000-8000-0000000000f8\''
insert into auth.sessions (id, user_id) values (:s_una, :una), (:s_thief, :una), (:s_vic, :vic);
set local role owner_like;
select probe.refused('an address nobody has', $$select private.owner_new('nobody@example.test')$$, 'P0001');
select probe.refused('an address that was never confirmed', $$select private.owner_new('new@example.test')$$, 'P0001');
select probe.refused('no address', $$select private.owner_new(null)$$, 'P0001');
select private.owner_new(' Una@Example.test ') as una \gset code_
reset role;
select probe.same('the code is twelve letters and digits in three groups, none that reads as another',
  :'code_una' ~ '^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$', true);
select probe.same('only its hash is kept, for thirty minutes', (select count(*) from private.owners o where o.user_id = :una
  and o.factor is null and o.code_hash = sha256(convert_to(replace(:'code_una', '-', ''), 'UTF8'))
  and o.code_until = now() + interval '30 minutes'), 1::bigint);
-- Somebody else with the code in hand: it is Una's, and counts for nobody else.
select probe.act('authenticated', :vic, 'aal1', :s_vic);
select probe.same('another person with the code: not begun', public.owner_begin(:'code_una'), false);
select probe.act('authenticated', :vic, 'aal2', :s_vic);
select probe.same('another person with the code: not seated', public.owner_seat(:'code_una'), false);
select probe.every_call('another person with the code', 'PT403');
-- The password alone.
select probe.act('authenticated', :una, 'aal1', :s_una);
select probe.same('an owner who has not sat down is known as that', public.owner_known(), 'unseated');
select probe.every_call('an unseated owner with the password', 'PT403');
select probe.same('the password and the code, before any authenticator: not seated', public.owner_seat(:'code_una'), false);
reset role;
-- Whoever has the password sets up an authenticator of their own at the project, without the code.
insert into auth.mfa_factors (id, user_id, status) values (:f_thief, :una, 'verified');
update auth.sessions set factor_id = :f_thief where id = :s_thief;
select probe.act('authenticated', :una, 'aal2', :s_thief);
select probe.every_call('the password and an authenticator set up without the code', 'PT403');
select probe.closed('the password and an authenticator set up without the code');
select probe.same('a guessed code seats nobody', public.owner_seat('ABCD-EFGH-JKLM'), false);
select probe.same('nor a second guess', public.owner_begin('2222-3333-4444'), false);
select probe.same('nor no code', public.owner_seat(null), false);
reset role;
select probe.same('two wrong tries are counted', (select code_tries::int from private.owners where user_id = :una), 2);
delete from auth.mfa_factors where id = :f_thief;
-- Una herself: the code right after the password, however she types it.
select probe.act('authenticated', :una, 'aal1', :s_una);
select probe.same('the code begins the set-up', public.owner_begin(lower(replace(:'code_una', '-', ' '))), true);
select probe.act('authenticated', :una, 'aal2', :s_una);
select probe.same('a token that says aal2 while the project made no such sign-in', public.owner_seat(:'code_una'), false);
reset role;
insert into auth.mfa_factors (id, user_id, status) values (:f_una, :una, 'unverified');
update auth.sessions set factor_id = :f_una where id = :s_una;
select probe.act('authenticated', :una, 'aal2', :s_una);
select probe.same('an authenticator that was never confirmed', public.owner_seat(:'code_una'), false);
reset role;
update auth.mfa_factors set status = 'verified' where id = :f_una;
select probe.act('authenticated', :una, 'aal2', :s_vic);
select probe.same('another person''s sign-in', public.owner_seat(:'code_una'), false);
select probe.act('authenticated', :una, 'aal2', :s_una);
select probe.every_call('an owner one step before sitting down', 'PT403');
select probe.same('Una sits down', public.owner_seat(:'code_una'), true);
select probe.same('and is seated', public.owner_known(), 'seated');
select probe.same('and reads the settings', (select count(*) from public.owner_settings()), 0::bigint);
select probe.same('the code is used up', public.owner_begin(:'code_una'), false);
select probe.same('for seating too', public.owner_seat(:'code_una'), false);
reset role;
select probe.same('nothing of the code is kept', (select count(*) from private.owners
  where user_id = :una and factor = :f_una and code_hash is null and code_until is null and code_tries = 0), 1::bigint);
-- Seated, the console opens only to a sign-in made with that very authenticator, while it is there.
insert into auth.mfa_factors (id, user_id, status) values (:f_thief, :una, 'verified');
select probe.act('authenticated', :una, 'aal2', :s_thief);
select probe.every_call('a sign-in made with another authenticator of the same account', 'PT403');
select probe.same('which cannot be seated either', public.owner_seat(:'code_una'), false);
reset role;
update auth.mfa_factors set status = 'unverified' where id = :f_una;
select probe.act('authenticated', :una, 'aal2', :s_una);
select probe.every_call('the authenticator is no longer confirmed', 'PT403');
reset role;
delete from auth.mfa_factors where id = :f_una;
select probe.act('authenticated', :una, 'aal2', :s_una);
select probe.every_call('the authenticator was removed', 'PT403');
reset role;
insert into auth.mfa_factors (id, user_id, status) values (:f_una, :una, 'verified');
-- A lost phone: the line is run again. The owner is unseated at once, and the old code is nothing.
set local role owner_like;
select private.owner_new('una@example.test') as una2 \gset code_
reset role;
select probe.act('authenticated', :una, 'aal2', :s_una);
select probe.every_call('an owner who was unseated', 'PT403');
select probe.same('the old code is nothing', public.owner_begin(:'code_una'), false);
select probe.same('the new one is', public.owner_begin(:'code_una2'), true);
-- Five wrong tries, and the right code is refused too until a new one is made.
select probe.same('wrong 2', public.owner_begin('AAAA-AAAA-AAAA'), false);
select probe.same('wrong 3', public.owner_seat('AAAA-AAAA-AAAB'), false);
select probe.same('wrong 4', public.owner_begin(repeat('A', 80)), false);
select probe.same('wrong 4 again', public.owner_begin('AAAA-AAAA-AAAC'), false);
select probe.same('wrong 5', public.owner_begin('AAAA-AAAA-AAAD'), false);
select probe.same('after five the right code is refused', public.owner_seat(:'code_una2'), false);
select probe.same('and begins nothing', public.owner_begin(:'code_una2'), false);
reset role;
select probe.same('five are counted and no more', (select code_tries::int from private.owners where user_id = :una), 5);
-- A code that is older than thirty minutes.
set local role owner_like;
select private.owner_new('una@example.test') as una3 \gset code_
reset role;
update private.owners set code_until = now() where user_id = :una;
select probe.act('authenticated', :una, 'aal2', :s_una);
select probe.same('a code past its time', public.owner_seat(:'code_una3'), false);
reset role;
select probe.same('is not counted as a wrong one', (select code_tries::int from private.owners where user_id = :una), 0);
-- An owner written into the table by hand, as before there was a set-up code: no owner anywhere.
update private.owners set code_hash = null, code_until = null where user_id = :una;
select probe.act('authenticated', :una, 'aal2', :s_una);
select probe.every_call('an owner without a code and without a seat', 'PT403');
select probe.same('whom no code seats', public.owner_seat(''), false);
reset role;
delete from auth.users where id in (:una, :vic, '00000000-0000-4000-8000-00000000000a');
select probe.same('nothing was written by any of them', (select count(*) from private.settings)
  + (select count(*) from private.plans) + (select count(*) from private.owner_log), 0::bigint);
select probe.same('and Ana is still there', (select count(*) from auth.users where id = :ana), 1::bigint);

-- 7. The owner, with the second factor.
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select probe.closed('the owner');
-- Settings: a revision that has to follow.
select probe.same('the first write is revision 1', public.owner_write_settings('parts', '{"chat":false}', 0), 1);
select probe.refused('a second console that saw nothing', $$select public.owner_write_settings('parts', '{"chat":true}', 0)$$, 'PT409');
select probe.same('the next is 2', public.owner_write_settings('parts', '{"chat":true}', 1), 2);
select probe.refused('the console that still holds 1', $$select public.owner_write_settings('parts', '{"voice":false}', 1)$$, 'PT409');
select probe.same('the same value again changes nothing', public.owner_write_settings('parts', '{"chat":true}', 2), 2);
select probe.refused('a section nobody knows', $$select public.owner_write_settings('keys', '{}', 0)$$, 'PT422');
select probe.refused('no section', $$select public.owner_write_settings(null, '{}', 0)$$, 'PT422');
select probe.refused('a value that is a list', $$select public.owner_write_settings('look', '[]', 0)$$, 'PT422');
select probe.refused('no value', $$select public.owner_write_settings('look', null, 0)$$, 'PT422');
select probe.refused('no revision', $$select public.owner_write_settings('look', '{}', null)$$, 'PT422');
select probe.refused('a value of 40 kB', $$select public.owner_write_settings('dishes',
  jsonb_build_object('hidden', repeat('x', 40000)), 0)$$, 'PT422');
select probe.refused('plans required before anything was bought',
  $$select public.owner_write_settings('plans', '{"required":true,"freeDays":7}', 0)$$, 'PT409');
select probe.refused('the same, spelled as a word',
  $$select public.owner_write_settings('plans', '{"required":"TRUE"}', 0)$$, 'PT409');
select probe.same('the free days may be set', public.owner_write_settings('plans', '{"required":false,"freeDays":5}', 0), 1);
select probe.same('the owner reads two sections with their revisions',
  (select string_agg(section || ' ' || revision, ', ' order by section) from public.owner_settings()), 'parts 2, plans 1');
select probe.same('three writes are logged, each with before and after',
  (select string_agg(coalesce(l.before::text, '-') || ' > ' || l.after::text, '; ' order by l.id) from public.owner_log() l
    where l.what = 'settings_written' and l.subject = 'parts'),
  '- > {"chat": false}; {"chat": false} > {"chat": true}');

-- People: found by the start of the address, counted, never named by dish.
select probe.same('found by the start of the address, whatever the case',
  (select string_agg(email, ',' order by email) from public.owner_people('AN')), 'ana@example.test');
select probe.same('everybody with an address, in order',
  (select string_agg(split_part(email, '@', 1), ',') from public.owner_people()), 'ana,ben,gon,ola,rem,ric');
select probe.same('what is said of Ana', (select row(email, joined, last_seen, owner, plan, source, until, hearts, meals)::text
  from public.owner_person(:ana)),
  row('ana@example.test', '2026-12-01T10:00:00Z'::timestamptz, '2026-12-20T10:00:00Z'::timestamptz, false, 'free',
    null::text, null::timestamptz, 2::bigint, 1::bigint)::text);
select probe.same('and an owner is marked', (select owner from public.owner_person(:ola)), true);
select probe.same('a percent sign finds nobody', (select count(*) from public.owner_people('%')), 0::bigint);
select probe.same('nor does an underscore stand for a letter', (select count(*) from public.owner_people('a_a')), 0::bigint);
select probe.refused('a search of 300 letters', format('select * from public.owner_people(%L)', repeat('a', 300)), 'PT422');
select probe.refused('half a place to go on from', $$select * from public.owner_people('', 'ana@example.test', null)$$, 'PT422');
select probe.refused('somebody who is not there', $$select * from public.owner_person('00000000-0000-4000-8000-0000000000ff')$$, 'PT404');
select probe.refused('somebody without an address', format('select * from public.owner_person(%L)', :nameless), 'PT404');
reset role;
-- 120 more, to turn the pages.
insert into auth.users (id, email) select gen_random_uuid(), 'page' || lpad(n::text, 3, '0') || '@example.test' from generate_series(1, 120) n;
select probe.act('authenticated', :ola, 'aal2', :s_ola);
create temp table seen (email text, id uuid, page int);
grant all on seen to authenticated;
insert into seen select email, id, 1 from public.owner_people('page');
insert into seen select p.email, p.id, 2 from (select * from seen where page = 1 order by email desc limit 1) last,
  public.owner_people('page', last.email, last.id) p;
insert into seen select p.email, p.id, 3 from (select * from seen where page = 2 order by email desc limit 1) last,
  public.owner_people('page', last.email, last.id) p;
select probe.same('fifty, fifty, twenty', (select string_agg(n::text, ',' order by page) from
  (select page, count(*) as n from seen group by page) pages), '50,50,20');
select probe.same('nobody twice and nobody left out', (select count(distinct email) from seen), 120::bigint);
select probe.same('in the order of the address', (select min(email) || ' ' || max(email) from seen where page = 2),
  'page051@example.test page100@example.test');

-- Plans: a gift is given, lengthened and ended; a bought one is only shown.
select probe.same('Ana is given Premium with no end', (select plan || ' ' || source || ' ' || coalesce(until::text, 'open')
  from public.owner_give_plan(:ana)), 'premium gift open');
select probe.same('and with an end', (select plan || ' ' || source || ' ' || (until = now() + interval '30 days')
  from public.owner_give_plan(:ana, now() + interval '30 days')), 'premium gift true');
select probe.refused('an end in the past', format('select * from public.owner_give_plan(%L, now() - interval ''1 hour'')', :ana), 'PT422');
select probe.refused('an end in twenty years', format('select * from public.owner_give_plan(%L, now() + interval ''20 years'')', :ana), 'PT422');
select probe.refused('no end at all, written as a date', format('select * from public.owner_give_plan(%L, ''infinity'')', :ana), 'PT422');
select probe.refused('a plan for nobody', $$select * from public.owner_give_plan('00000000-0000-4000-8000-0000000000ff')$$, 'PT404');
select probe.act('authenticated', :ana, 'aal1', :s_ana);
select probe.same('Ana reads her own plan', (select plan || ' ' || source || ' ' || (joined = '2026-12-01T10:00:00Z') from public.my_plan()),
  'premium gift true');
select probe.act('authenticated', :ben, 'aal1');
select probe.same('Ben reads his: free', (select plan || coalesce(source, '') from public.my_plan()), 'free');
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select probe.same('the gift is ended', (select plan || coalesce(source, '') from public.owner_end_plan(:ana)), 'free');
select probe.same('ended twice is ended once', (select plan from public.owner_end_plan(:ana)), 'free');
select probe.same('given twice and ended once in the log', (select string_agg(what, ',' order by id) from public.owner_log()
  where person = 'ana@example.test'), 'plan_given,plan_given,plan_ended');
reset role;
set local role owner_like;
select probe.refused('a line changed under cover of forgetting its person',
  $$update private.owner_log set person = null, after = '{"source": "apple"}' where person is not null$$, 'PT403');
reset role;
-- A gift that ran out is the free plan again, to the person and to the console.
set local role owner_like;
insert into private.plans (user_id, source, until) values (:ben, 'gift', now() - interval '1 minute');
-- What a verified purchase would write, by the one function that sets a plan.
select private.set_plan(:ana, 'apple', now() + interval '1 year');
-- And what keeping it marks (supabase/tests/shop.sql tries the keeping itself).
update private.shop_door set proven_at = now();
reset role;
select probe.act('authenticated', :ben, 'aal1');
select probe.same('a gift that ran out is free', (select plan from public.my_plan()), 'free');
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select probe.same('and the console sees when it ended', (select plan || ' ' || source || ' ' || (until < now())
  from public.owner_person(:ben)), 'free gift true');
select probe.same('a bought plan is shown', (select plan || ' ' || source from public.owner_person(:ana)), 'premium apple');
select probe.refused('and not given over', format('select * from public.owner_give_plan(%L)', :ana), 'PT409');
select probe.refused('nor ended', format('select * from public.owner_end_plan(%L)', :ana), 'PT409');
select probe.refused('nor is its person deleted', format('select public.owner_delete_person(%L, %L)', :ana, 'ana@example.test'), 'PT409');
select probe.same('once something was bought, plans may be required',
  public.owner_write_settings('plans', '{"required":true,"freeDays":5}', 1), 2);
reset role;
-- A gift on top of a purchase: Zed bought for a year and was given a gift without end, which
-- counts while it is there. When the gift ends, what he bought counts again at once; and a short
-- gift never takes the place of a purchase that runs longer.
insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000b', 'zed@example.test');
\set zed '\'00000000-0000-4000-8000-00000000000b\''
set local role owner_like;
insert into private.purchases (store, original, user_id, plan, until_ms, revoked, sandbox, seen_ms)
  values ('google', 'R1', :zed, 'yearly', (extract(epoch from now() + interval '300 days') * 1000)::bigint, false, false, 1);
select private.set_plan(:zed, 'gift', null);
reset role;
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select probe.same('the gift ends and the purchase counts', (select plan || ' ' || source from public.owner_end_plan(:zed)), 'premium google');
select probe.refused('which the owner cannot end', format('select * from public.owner_end_plan(%L)', :zed), 'PT409');
select probe.refused('nor give over', format('select * from public.owner_give_plan(%L, now() + interval ''2 days'')', :zed), 'PT409');
reset role;
set local role owner_like;
select private.set_plan(:zed, 'gift', now() + interval '1 day');
reset role;
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select probe.same('a short gift does not shorten what was bought',
  (select plan || ' ' || source from public.owner_give_plan(:zed, now() + interval '2 days')), 'premium google');
reset role;
delete from auth.users where id = :zed;

-- The purchase runs out: the owner may give a gift again, and the person may be deleted.
set local role owner_like;
select private.set_plan(:ana, 'google', now() - interval '1 minute');
reset role;
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select probe.same('a gift after a purchase that ran out', (select plan || ' ' || source from public.owner_give_plan(:ana)), 'premium gift');

-- Deleting a person: the address typed once more, never an owner, and the log forgets who it was.
select probe.refused('the wrong address', format('select public.owner_delete_person(%L, %L)', :ana, 'ben@example.test'), 'PT422');
select probe.refused('no address', format('select public.owner_delete_person(%L, null)', :ana), 'PT422');
select probe.refused('an owner', format('select public.owner_delete_person(%L, %L)', :ric, 'ric@example.test'), 'PT409');
select probe.refused('oneself', format('select public.owner_delete_person(%L, %L)', :ola, 'ola@example.test'), 'PT409');
select probe.refused('nobody', $$select public.owner_delete_person('00000000-0000-4000-8000-0000000000ff', 'x@example.test')$$, 'PT404');
select public.owner_delete_person(:ana, 'ana@example.test');
reset role;
select probe.same('Ana is gone with everything of hers', (select count(*) from auth.users where id = :ana)
  + (select count(*) from public.hearts) + (select count(*) from public.cooking_history)
  + (select count(*) from public.cooking_sessions) + (select count(*) from private.plans where user_id = :ana), 0::bigint);
select probe.same('the log names her nowhere', (select count(*) from private.owner_log
  where person is not null or to_jsonb(owner_log)::text ~* 'ana@|000000000001'), 0::bigint);
select probe.same('it says that a person was deleted, and nothing else of it',
  (select to_jsonb(l) - 'id' - 'at' - 'owner' from private.owner_log l where what = 'person_deleted'),
  '{"what": "person_deleted", "after": null, "before": null, "person": null, "subject": null}'::jsonb);
select probe.same('and still that plans were given', (select count(*) from private.owner_log where what like 'plan_%'), 6::bigint);
-- A person who deletes their own account is forgotten by the log the same way.
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select count(*) from public.owner_give_plan(:ben) \gset ignored_
select probe.act('authenticated', :ben, 'aal1');
select public.delete_my_account();
reset role;
select probe.same('Ben is in no line either', (select count(*) from private.owner_log where person is not null), 0::bigint);

-- The log: read fifty at a time, and changed by nobody, the owner of the tables included.
select probe.act('authenticated', :ola, 'aal2', :s_ola);
select probe.same('the newest first', (select what from public.owner_log() limit 1), 'plan_given');
select probe.same('and on from a line', (select count(*) from public.owner_log((select min(id) + 2 from public.owner_log()))), 2::bigint);
select probe.same('the owner of a line is named by address', (select distinct owner from public.owner_log()), 'ola@example.test');
reset role;
set local role owner_like;
select probe.refused('a line rewritten by whoever owns the table', $$update private.owner_log set what = 'plan_ended'$$, 'PT403');
select probe.refused('another owner written into a line', format('update private.owner_log set owner = %L', :ric), 'PT403');
select probe.refused('a person written into a line', format('update private.owner_log set person = %L', :ric), 'PT403');
select probe.refused('a line taken out', 'delete from private.owner_log', 'PT403');
select probe.refused('the log emptied', 'truncate private.owner_log', 'PT403');
select probe.refused('a line of a kind nobody knows', format('insert into private.owner_log (owner, what) values (%L, %L)', :ola, 'anything'), '23514');
reset role;
-- An owner who is deleted altogether stays in the log as somebody without an address.
delete from auth.users where id = :ola;
select probe.act('authenticated', :ric, 'aal2', :s_ric);
select probe.same('the lines of an owner who is gone stay', (select count(*) from public.owner_log() where owner is null) > 5, true);
reset role;

-- Nothing here is open that should not be.
select probe.same('every table of the console is locked', (select count(*) from pg_class c
  where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and not c.relrowsecurity), 0::bigint);
select probe.same('nobody holds a right on them', (select count(*) from information_schema.role_table_grants
  where table_schema = 'private' and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')), 0::bigint);
select probe.same('no function in the open schema runs with more rights than its caller',
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef), 0::bigint);
select probe.same('every function with more rights names its search path',
  (select count(*) from pg_proc p where p.pronamespace = 'private'::regnamespace and p.prosecdef
    and not coalesce(p.proconfig, '{}') @> array['search_path=""']), 0::bigint);
select probe.same('a guest may call the reading of the settings, the four of the shop that ask for its secret, and nothing else',
  (select string_agg(p.pronamespace::regnamespace || '.' || p.proname, ',' order by p.pronamespace::regnamespace::text, p.proname) from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and has_function_privilege('anon', p.oid, 'execute')), 'private.read_settings,private.shop_find,private.shop_keep,private.shop_proven,private.shop_tester,public.kucino_settings,public.shop_find,public.shop_keep,public.shop_proven,public.shop_tester');
select probe.same('the secret key may call none of it',
  (select count(*) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
    and (p.proname ~ '^owner|plan|people|settings|keep_log') and has_function_privilege('service_role', p.oid, 'execute')), 0::bigint);
select probe.same('the first migration keeps what it gave',
  has_function_privilege('authenticated', 'private.finish_cooking(uuid, uuid, text, text, jsonb, timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'private.delete_account()', 'execute'), true);
select 'all kept' as promises;
rollback;
