-- Every promise of the purchases table and its four functions, tried as each wrong caller. Ends
-- in a rollback, so it leaves nothing behind. Run by tests/storage/shop.test.ts on a throwaway Postgres.
begin;
create schema probe;
-- Becomes a caller: the role, what their token says, and the header the shop's secret comes in.
create function probe.act(who text, secret text default null, person uuid default null) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when person is null then '' else
    jsonb_build_object('sub', person, 'role', who)::text end, true);
  perform set_config('request.headers', case when secret is null then '{}' else
    jsonb_build_object('x-kucino-shop', secret)::text end, true);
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
-- Now, in the store's milliseconds, and so many days from now.
create function probe.ms(days numeric default 0) returns bigint language sql as
  $$ select floor(extract(epoch from now()) * 1000)::bigint + (days * 86400000)::bigint $$;
create function probe.bought(store text, original text, person uuid, until bigint, seen bigint,
  revoked boolean default false, sandbox boolean default false, plan text default 'monthly', replaces text default null)
returns jsonb language sql as $$
  select jsonb_build_object('store', store, 'original', original, 'person', person, 'plan', plan,
    'until', until, 'revoked', revoked, 'sandbox', sandbox, 'seen', seen, 'replaces', replaces)
$$;
-- The four calls, and the inner ones nobody is given.
create function probe.every_call(who text, code text) returns void language plpgsql as $f$
declare
  ana constant uuid := '00000000-0000-4000-8000-000000000001';
  one text;
begin
  foreach one in array array[
    format('select public.shop_keep(%L)', probe.bought('apple', 'A-wrong', ana, probe.ms(30), 5)),
    $$select public.shop_find('apple', 'A1')$$, format('select public.shop_tester(%L)', ana), 'select public.shop_proven()',
    format('select private.shop_keep(%L)', probe.bought('apple', 'A-wrong', ana, probe.ms(30), 5)),
    $$select private.shop_find('apple', 'A1')$$, format('select private.shop_tester(%L)', ana), 'select private.shop_proven()'
  ] loop
    perform probe.refused(who || ': ' || one, one, code);
  end loop;
end $f$;
create function probe.closed(who text) returns void language plpgsql as $f$
declare
  one text;
begin
  foreach one in array array[
    'select * from private.purchases', 'select * from private.shop_door', 'select * from private.shop_testers',
    'delete from private.purchases', 'update private.shop_door set writer_hash = null',
    $$update private.shop_door set proven_at = now()$$,
    $$insert into private.shop_testers (user_id) values ('00000000-0000-4000-8000-000000000001')$$,
    $$insert into private.purchases (store, original, user_id, plan, until_ms, revoked, sandbox, seen_ms)
      values ('apple', 'X', '00000000-0000-4000-8000-000000000001', 'yearly', 9999999999999, false, false, 1)$$,
    'select private.shop_new_writer()', 'select private.shop_or_refuse()',
    $$select private.shop_settle_plan('00000000-0000-4000-8000-000000000001')$$,
    $$select private.set_plan('00000000-0000-4000-8000-000000000001', 'apple', null)$$
  ] loop
    perform probe.refused(who || ': ' || one, one, '42501');
  end loop;
end $f$;
grant usage on schema probe to anon, authenticated, service_role, owner_like;

insert into auth.users (id, email)
select ('00000000-0000-4000-8000-00000000000' || n)::uuid, name || '@example.test'
from unnest(array['ana', 'ben', 'tess', 'gia']) with ordinality as t (name, n);
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000007');
\set ana '\'00000000-0000-4000-8000-000000000001\''
\set ben '\'00000000-0000-4000-8000-000000000002\''
\set tess '\'00000000-0000-4000-8000-000000000003\''
\set gia '\'00000000-0000-4000-8000-000000000004\''
\set nameless '\'00000000-0000-4000-8000-000000000007\''
\set guess '\'0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\''

-- 1. Before a secret was ever made, nothing opens, whatever is brought.
select probe.act('anon', :guess);
select probe.every_call('no secret made yet', 'PT403');
reset role;

-- The owner of the project makes the secret and marks a tester, as in the SQL editor.
set local role owner_like;
select private.shop_new_writer() as secret \gset
select probe.same('the secret is 64 letters and digits', :'secret' ~ '^[0-9a-f]{64}$', true);
select probe.same('only its hash is kept', (select writer_hash = sha256(convert_to(:'secret', 'UTF8'))
  and position(:'secret' in d::text) = 0 from private.shop_door d), true);
insert into private.shop_testers (user_id) values (:tess);
reset role;

-- 2. Every wrong caller.
select probe.act('anon');
select probe.every_call('a guest without the secret', 'PT403');
select probe.closed('a guest without the secret');
select probe.act('anon', :guess);
select probe.every_call('a guest with a guess', 'PT403');
select probe.act('anon', left(:'secret', 31));
select probe.every_call('a guest with a part of it', 'PT403');
select probe.act('anon', :'secret' || ' ');
select probe.every_call('a guest with more than it', 'PT403');
select probe.act('anon', upper(:'secret'));
select probe.every_call('a guest with it in capitals', 'PT403');
select probe.act('authenticated', null, :ana);
select probe.every_call('a signed-in person', '42501');
select probe.closed('a signed-in person');
select probe.act('authenticated', :'secret', :ana);
select probe.every_call('a signed-in person who has the secret', '42501');
select probe.act('service_role', :'secret');
select probe.every_call('the secret key of the project, with the secret', '42501');
select probe.closed('the secret key of the project');
select probe.act('anon', :'secret');
select probe.closed('the server itself: the tables and the inner functions stay shut');
reset role;

-- 3. A test purchase: nothing for a person, a plan for a tester, and never "proven".
select probe.act('anon', :'secret');
select probe.same('not proven at first', public.shop_proven(), false);
select probe.same('Tess is a tester', public.shop_tester(:tess), true);
select probe.same('Ben is not', public.shop_tester(:ben), false);
select probe.same('a test purchase is kept', public.shop_keep(probe.bought('apple', 'S1', :ben, probe.ms(30), 10, sandbox => true)), 'kept');
select probe.same('and a tester''s', public.shop_keep(probe.bought('apple', 'S2', :tess, probe.ms(30), 10, sandbox => true)), 'kept');
select probe.same('still not proven', public.shop_proven(), false);
select probe.act('authenticated', null, :ben);
select probe.same('it opens nothing for a person', (select plan from public.my_plan()), 'free');
select probe.act('authenticated', null, :tess);
select probe.same('it opens Kucino for a tester', (select plan || ' ' || source from public.my_plan()), 'premium apple');

-- 4. The rule: one purchase, one account; the newest word wins.
select probe.act('anon', :'secret');
select probe.ms(30) as month \gset
select probe.same('a live purchase is kept', public.shop_keep(probe.bought('apple', 'A1', :ana, :month, 1000)), 'kept');
select probe.same('now proven', public.shop_proven(), true);
select probe.same('found as it was sent', public.shop_find('apple', 'A1'),
  probe.bought('apple', 'A1', :ana, :month, 1000) - 'replaces');
select probe.same('another store has no such purchase', public.shop_find('google', 'A1'), null::jsonb);
select probe.same('said twice', public.shop_keep(probe.bought('apple', 'A1', :ana, :month, 1000)), 'same');
select probe.same('said again later', public.shop_keep(probe.bought('apple', 'A1', :ana, :month, 1500)), 'same');
select probe.same('an older word', public.shop_keep(probe.bought('apple', 'A1', :ana, probe.ms(90), 900)), 'stale');
select probe.same('a live purchase never becomes a test', public.shop_keep(probe.bought('apple', 'A1', :ana, probe.ms(90), 2000, sandbox => true)), 'stale');
select probe.same('somebody else brings the same purchase', public.shop_keep(probe.bought('apple', 'A1', :ben, :month, 5000)), 'taken');
select probe.same('and it stays whose it was', public.shop_find('apple', 'A1') ->> 'person', :ana);
select probe.same('an account that is not there', public.shop_keep(probe.bought('apple', 'A9', '00000000-0000-4000-8000-00000000dead', :month, 1)), 'nobody');
select probe.same('nor one without an address', public.shop_keep(probe.bought('apple', 'A9', :nameless, :month, 1)), 'nobody');
select probe.refused('a store nobody knows', format('select public.shop_keep(%L)', probe.bought('amazon', 'A9', :ana, :month, 1)), 'PT422');
select probe.refused('a plan nobody knows', format('select public.shop_keep(%L)', probe.bought('apple', 'A9', :ana, :month, 1, plan => 'weekly')), 'PT422');
select probe.refused('no person', $$select public.shop_keep('{"store":"apple","original":"A9","plan":"yearly","until":5,"revoked":false,"sandbox":false,"seen":1}')$$, 'PT422');
select probe.refused('a person who is no id', $$select public.shop_keep('{"store":"apple","original":"A9","person":"ana","plan":"yearly","until":5,"revoked":false,"sandbox":false,"seen":1}')$$, 'PT422');
select probe.refused('words where a yes or no belongs', $$select public.shop_keep('{"store":"apple","original":"A9","person":"00000000-0000-4000-8000-000000000001","plan":"yearly","until":5,"revoked":"false","sandbox":false,"seen":1}')$$, 'PT422');
select probe.refused('a time that is no whole number', $$select public.shop_keep('{"store":"apple","original":"A9","person":"00000000-0000-4000-8000-000000000001","plan":"yearly","until":5.5,"revoked":false,"sandbox":false,"seen":1}')$$, 'PT422');
select probe.refused('nothing at all', 'select public.shop_keep(null)', 'PT422');
select probe.act('authenticated', null, :ana);
select probe.same('the plan is there at once', (select plan || ' ' || source || ' ' || (until = to_timestamp(:month / 1000.0)) from public.my_plan()), 'premium apple true');
select probe.act('authenticated', null, :ben);
select probe.same('and nobody else has it', (select plan from public.my_plan()), 'free');

-- 5. Renewed, then refunded: my_plan() follows in the same moment.
select probe.act('anon', :'secret');
select probe.ms(60) as two_months \gset
select probe.same('a renewal', public.shop_keep(probe.bought('apple', 'A1', :ana, :two_months, 2000)), 'kept');
select probe.act('authenticated', null, :ana);
select probe.same('moves the end', (select until = to_timestamp(:two_months / 1000.0) from public.my_plan()), true);
select probe.act('anon', :'secret');
select probe.same('a refund', public.shop_keep(probe.bought('apple', 'A1', :ana, :two_months, 3000, revoked => true)), 'kept');
select probe.act('authenticated', null, :ana);
select probe.same('ends the plan at once', (select plan from public.my_plan()), 'free');
select probe.act('anon', :'secret');
-- A copy of the word from before the refund, sent again with the refund's own time: the refund holds.
select probe.same('the word before a refund, at the refund''s very moment', public.shop_keep(probe.bought('apple', 'A1', :ana, :two_months, 3000)), 'stale');
select probe.same('the purchase stays taken back', (public.shop_find('apple', 'A1') ->> 'revoked')::boolean, true);
select probe.act('authenticated', null, :ana);
select probe.same('and the plan stays ended', (select plan from public.my_plan()), 'free');
select probe.act('anon', :'secret');
select probe.same('the refund said twice is the same word', public.shop_keep(probe.bought('apple', 'A1', :ana, :two_months, 3000, revoked => true)), 'same');
select probe.same('the store takes the refund back', public.shop_keep(probe.bought('apple', 'A1', :ana, :two_months, 4000)), 'kept');
select probe.same('the plan runs again', (select count(*) from private.shop_find('apple', 'A1') where true), 1::bigint);
select probe.act('authenticated', null, :ana);
select probe.same('and is back', (select plan from public.my_plan()), 'premium');
select probe.act('anon', :'secret');
select probe.same('it ran out', public.shop_keep(probe.bought('apple', 'A1', :ana, probe.ms(-1), 5000)), 'kept');
select probe.act('authenticated', null, :ana);
select probe.same('a plan that ran out is free', (select plan from public.my_plan()), 'free');

-- 6. Two purchases of one person, and one that takes the place of another (Google).
select probe.act('anon', :'secret');
select probe.same('a first token', public.shop_keep(probe.bought('google', 'G1', :ana, probe.ms(20), 100)), 'kept');
select probe.same('a second in its place', public.shop_keep(probe.bought('google', 'G2', :ana, probe.ms(365), 200, plan => 'yearly', replaces => 'G1')), 'kept');
select probe.same('the first opens nothing any more', (public.shop_find('google', 'G1') ->> 'revoked')::boolean, true);
select probe.same('nobody can end another''s purchase that way', public.shop_keep(probe.bought('google', 'G3', :ben, probe.ms(30), 300, replaces => 'G2')), 'kept');
select probe.same('Ana''s still runs', (public.shop_find('google', 'G2') ->> 'revoked')::boolean, false);
select probe.act('authenticated', null, :ana);
select probe.same('the longest one counts', (select source from public.my_plan()), 'google');

-- 7. A gift from an owner and a purchase.
reset role;
set local role owner_like;
select private.set_plan(:gia, 'gift', null);
reset role;
select probe.act('anon', :'secret');
select probe.same('bought on top of a gift without end', public.shop_keep(probe.bought('apple', 'A4', :gia, probe.ms(30), 100)), 'kept');
select probe.act('authenticated', null, :gia);
select probe.same('the gift stays', (select source || ' ' || (until is null) from public.my_plan()), 'gift true');
reset role;
set local role owner_like;
select private.set_plan(:gia, 'gift', now() + interval '3 days');
reset role;
select probe.act('anon', :'secret');
select probe.same('renewed past the end of a short gift', public.shop_keep(probe.bought('apple', 'A4', :gia, probe.ms(60), 200)), 'kept');
select probe.act('authenticated', null, :gia);
select probe.same('the purchase counts', (select source from public.my_plan()), 'apple');
select probe.act('anon', :'secret');
select probe.same('a refund of a purchase that was no plan changes none', public.shop_keep(probe.bought('apple', 'S1', :ben, probe.ms(30), 20, revoked => true, sandbox => true)), 'kept');
reset role;

-- 8. A deleted account takes its purchases along, and the shop stays proven.
select probe.same('Ana has three', (select count(*) from private.purchases where user_id = :ana), 3::bigint);
select probe.act('authenticated', null, :ana);
select public.delete_my_account();
reset role;
select probe.same('none is left', (select count(*) from private.purchases where user_id = :ana), 0::bigint);
select probe.same('nor her plan', (select count(*) from private.plans where user_id = :ana), 0::bigint);
select probe.same('the others keep theirs', (select count(*) from private.purchases), 4::bigint);
select probe.act('anon', :'secret');
select probe.same('still proven', public.shop_proven(), true);
reset role;

-- 9. A new secret: the old one opens nothing from then on.
set local role owner_like;
select private.shop_new_writer() as second \gset
reset role;
select probe.same('a new one each time', :'second' <> :'secret', true);
select probe.act('anon', :'secret');
select probe.every_call('the old secret', 'PT403');
select probe.act('anon', :'second');
select probe.same('the new one opens', public.shop_tester(:tess), true);
reset role;
set local role owner_like;
update private.shop_door set writer_hash = null;
reset role;
select probe.act('anon', :'second');
select probe.every_call('after the way in was closed', 'PT403');
reset role;

-- Nothing here is open that should not be.
select probe.same('every table of the shop is locked', (select count(*) from pg_class c
  where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and not c.relrowsecurity), 0::bigint);
select probe.same('nobody holds a right on them', (select count(*) from information_schema.role_table_grants
  where table_schema = 'private' and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')), 0::bigint);
select probe.same('no function in the open schema runs with more rights than its caller',
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef), 0::bigint);
select probe.same('every function of the shop names an empty search path',
  (select count(*) from pg_proc p where p.proname ~ '^shop_' and not coalesce(p.proconfig, '{}') @> array['search_path=""']), 0::bigint);
select probe.same('a signed-in person and the secret key may call none of it',
  (select count(*) from pg_proc p where p.proname ~ '^shop_' and (has_function_privilege('authenticated', p.oid, 'execute')
    or has_function_privilege('service_role', p.oid, 'execute'))), 0::bigint);
select probe.same('a guest may call the four and no inner one',
  (select string_agg(p.pronamespace::regnamespace || '.' || p.proname, ',' order by p.pronamespace::regnamespace::text, p.proname) from pg_proc p
    where p.proname ~ '^shop_' and has_function_privilege('anon', p.oid, 'execute')),
  'private.shop_find,private.shop_keep,private.shop_proven,private.shop_tester,public.shop_find,public.shop_keep,public.shop_proven,public.shop_tester');
select 'all kept' as promises;
rollback;
