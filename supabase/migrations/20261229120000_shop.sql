-- The purchases of Kucino: which purchase in a store belongs to which account, and the one way a
-- bought plan is written. NOT applied to any hosted project by whoever wrote it.
--
-- Kucino's server checks a purchase with the store first (Apple's signature, Google's own answer)
-- and then calls the four functions at the end. It has no key that could do more: it comes with
-- the publishable key, as a guest, and with one secret text in the header `x-kucino-shop`. Each
-- function compares the hash of that text with the one kept here before it does anything, the
-- way Supabase's guide "Securing your API" describes for additional keys. So the secret opens
-- these four functions and no table, and without it a guest is refused like everybody else.
--
-- The secret is made HERE, by the owner of the project, in the SQL editor and nowhere else:
--   select private.shop_new_writer();
-- It answers with a new random text, once. Only its hash is kept. Copy the text into the web
-- host's setting KUCINO_SHOP_WRITER and into nothing else. Running it again makes a new one, and
-- the old one opens nothing from then on. To close the shop's way in altogether:
--   update private.shop_door set writer_hash = null;
--
-- Who may try the shop with a store's test purchases is said in the SQL editor as well:
--   insert into private.shop_testers (user_id) select id from auth.users where email = '<the address>';
-- Nothing in Kucino can write that table.

-- One row, always. `proven_at`: when a purchase from a live store was first kept. It stays when
-- that account is deleted later, so "plans are required" cannot fall back by a deletion.
create table private.shop_door (
  one boolean primary key default true check (one),
  writer_hash bytea check (writer_hash is null or octet_length(writer_hash) = 32),
  proven_at timestamptz
);
insert into private.shop_door default values;

create table private.shop_testers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- One row for each purchase, under the store's own name for it: Apple's original transaction id,
-- Google's purchase token. Every renewal of a subscription carries the same one. Nothing else of
-- the person is here: no name, no address, no card, no amount. The stores give us none of those.
-- Times are whole milliseconds, exactly as the store said them, so that "the same word twice" and
-- "an older word" are told apart without rounding.
create table private.purchases (
  store text not null check (store in ('apple', 'google')),
  original text not null check (length(original) between 1 and 2000),
  -- A deleted account's purchases go with it.
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('monthly', 'yearly')),
  until_ms bigint not null check (until_ms >= 0),
  -- Refunded, taken back, on hold or paused: it opens nothing, whatever the end says.
  revoked boolean not null,
  -- Bought in a store's test surroundings. It opens Kucino for a tester and for nobody else.
  sandbox boolean not null,
  -- When the store said so. An older word about the same purchase changes nothing.
  seen_ms bigint not null check (seen_ms > 0),
  kept_at timestamptz not null default now(),
  primary key (store, original)
);
create index purchases_of on private.purchases (user_id);

revoke all on private.shop_door, private.shop_testers, private.purchases from public, anon, authenticated, service_role;
alter table private.shop_door enable row level security;
alter table private.shop_testers enable row level security;
alter table private.purchases enable row level security;

-- Makes the secret (see the top). For the owner of the project alone: nobody is given this.
create function private.shop_new_writer() returns text
language plpgsql set search_path = '' as $$
declare
  -- Two random numbers of 122 bits each, written as 64 letters and digits.
  made text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update private.shop_door set writer_hash = sha256(convert_to(made, 'UTF8'));
  return made;
end $$;

-- One refusal for everybody who does not bring the secret: a guest, a signed-in person, an owner,
-- a token made with the project's secret key, and everybody while no secret was ever made.
create function private.shop_or_refuse() returns void
language plpgsql stable set search_path = '' as $$
declare
  said text := nullif(current_setting('request.headers', true), '')::json ->> 'x-kucino-shop';
  held bytea;
begin
  select d.writer_hash into held from private.shop_door d;
  -- The hashes are compared, so how long this takes says nothing of the text itself.
  if said is null or held is null or length(said) not between 32 and 200
      or sha256(convert_to(said, 'UTF8')) <> held then
    raise exception 'no_shop' using errcode = 'PT403';
  end if;
end $$;

-- A person's plan as their purchases say it now. A purchase that runs sets it; one that was
-- refunded or took back ends it AT ONCE, and private.my_plan() says "free" from the same moment.
-- A gift from an owner that runs at least as long is left alone. A purchase that runs longer than
-- a gift takes its place (and if that purchase is refunded later, the gift does not come back:
-- an owner can give it again).
create function private.shop_settle_plan(person uuid) returns void
language plpgsql set search_path = '' as $$
declare
  now_ms constant bigint := floor(extract(epoch from now()) * 1000);
  tester constant boolean := exists (select from private.shop_testers t where t.user_id = person);
  best private.purchases;
  ends timestamptz;
  held private.plans;
  gift boolean;
begin
  -- One at a time for each person, also when they have no plan yet.
  perform pg_advisory_xact_lock(hashtextextended('kucino plan ' || person::text, 0));
  select * into best from private.purchases p
    where p.user_id = person and not p.revoked and p.until_ms > now_ms and (not p.sandbox or tester)
    order by p.until_ms desc, p.store, p.original limit 1;
  select * into held from private.plans p where p.user_id = person for update;
  gift := held.source = 'gift' and (held.until is null or held.until > now());
  if best.store is not null then
    ends := to_timestamp(best.until_ms / 1000.0);
    if gift is true and (held.until is null or held.until >= ends) then
      return;
    end if;
    if held.source is distinct from best.store or held.until is distinct from ends then
      perform private.set_plan(person, best.store, ends);
    end if;
  elsif held.source in ('apple', 'google') and (held.until is null or held.until > now()) then
    perform private.set_plan(person, held.source, now());
  end if;
end $$;

-- Keeps what a store said of one purchase, and answers with what came of it:
--   kept: written.  same: said before.  stale: older than what is known.
--   taken: this purchase belongs to another account, and stays theirs.
--   nobody: there is no such account (any more).
-- One purchase serves one account for ever; the newest word of the store wins; a purchase once
-- seen in a live store never becomes a test purchase, or the other way round. The same rule is
-- written out for the server's tests in apps/api/shop/ledger.ts (settle).
create function private.shop_keep(purchase jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  next private.purchases;
  known private.purchases;
  replaces text;
  outcome text;
begin
  perform private.shop_or_refuse();
  begin
    if jsonb_typeof(purchase -> 'revoked') <> 'boolean' or jsonb_typeof(purchase -> 'sandbox') <> 'boolean'
        or jsonb_typeof(purchase -> 'until') <> 'number' or jsonb_typeof(purchase -> 'seen') <> 'number'
        or jsonb_typeof(purchase -> 'original') <> 'string'
        or jsonb_typeof(coalesce(purchase -> 'replaces', 'null')) not in ('string', 'null') then
      raise exception 'wrong_purchase' using errcode = 'PT422';
    end if;
    next.store := purchase ->> 'store';
    next.original := purchase ->> 'original';
    next.user_id := (purchase ->> 'person')::uuid;
    next.plan := purchase ->> 'plan';
    next.until_ms := (purchase ->> 'until')::bigint;
    next.revoked := (purchase ->> 'revoked')::boolean;
    next.sandbox := (purchase ->> 'sandbox')::boolean;
    next.seen_ms := (purchase ->> 'seen')::bigint;
    replaces := purchase ->> 'replaces';
  exception when invalid_text_representation or numeric_value_out_of_range or datatype_mismatch then
    raise exception 'wrong_purchase' using errcode = 'PT422';
  end;
  if (next.store in ('apple', 'google') and next.plan in ('monthly', 'yearly')
      and length(next.original) between 1 and 2000 and next.user_id is not null
      and next.until_ms >= 0 and next.seen_ms > 0
      and (replaces is null or length(replaces) between 1 and 2000)) is not true then
    raise exception 'wrong_purchase' using errcode = 'PT422';
  end if;
  -- The account is held while this runs, so it cannot be deleted halfway. Somebody who signed in
  -- without a name, were that ever switched on, buys nothing.
  perform from auth.users u where u.id = next.user_id and u.email is not null for key share;
  if not found then
    return 'nobody';
  end if;
  -- One word about a purchase at a time, also when the purchase has no row yet.
  perform pg_advisory_xact_lock(hashtextextended('kucino purchase ' || next.store || ' ' || next.original, 0));
  select * into known from private.purchases p
    where p.store = next.store and p.original = next.original for update;
  if known.store is null then
    insert into private.purchases (store, original, user_id, plan, until_ms, revoked, sandbox, seen_ms)
      values (next.store, next.original, next.user_id, next.plan, next.until_ms, next.revoked, next.sandbox, next.seen_ms);
    outcome := 'kept';
  elsif known.user_id <> next.user_id then
    return 'taken';
  elsif next.seen_ms < known.seen_ms or next.sandbox <> known.sandbox
      -- Two words of the same moment: the one that takes the purchase back holds. A copy of the
      -- word from before a refund, sent again, must not bring the plan back.
      or (next.seen_ms = known.seen_ms and known.revoked and not next.revoked) then
    outcome := 'stale';
  elsif next.until_ms = known.until_ms and next.revoked = known.revoked and next.plan = known.plan then
    update private.purchases p set seen_ms = next.seen_ms
      where p.store = next.store and p.original = next.original;
    outcome := 'same';
  else
    update private.purchases p
      set plan = next.plan, until_ms = next.until_ms, revoked = next.revoked, seen_ms = next.seen_ms, kept_at = now()
      where p.store = next.store and p.original = next.original;
    outcome := 'kept';
  end if;
  if outcome = 'kept' and replaces is not null then
    -- The purchase this one took the place of opens nothing any more. Only the same account's.
    update private.purchases p set revoked = true, seen_ms = greatest(p.seen_ms, next.seen_ms), kept_at = now()
      where p.store = next.store and p.original = replaces and p.user_id = next.user_id and not p.revoked;
  end if;
  if outcome = 'kept' and not next.sandbox then
    update private.shop_door d set proven_at = now() where d.proven_at is null;
  end if;
  perform private.shop_settle_plan(next.user_id);
  return outcome;
end $$;

-- One purchase as it is kept, in the words the server sent it. Nothing: there is none.
create function private.shop_find(store text, original text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.shop_or_refuse();
  return (select jsonb_build_object('store', p.store, 'original', p.original, 'person', p.user_id,
      'plan', p.plan, 'until', p.until_ms, 'revoked', p.revoked, 'sandbox', p.sandbox, 'seen', p.seen_ms)
    from private.purchases p where p.store = shop_find.store and p.original = shop_find.original);
end $$;

-- Whether this account may open Kucino with a store's test purchase.
create function private.shop_tester(person uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.shop_or_refuse();
  return exists (select from private.shop_testers t where t.user_id = person);
end $$;

-- Whether a purchase from a live store was ever kept.
create function private.shop_proven() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.shop_or_refuse();
  return (select d.proven_at is not null from private.shop_door d);
end $$;

-- The owner's settings, as the migration before this one wrote them, with ONE line changed:
-- "plans are required" is refused until a purchase from a live store was kept (the door above).
-- Before, any plan with a store's name on it would do, and a tester's trial purchase has one.
create or replace function private.owner_write_settings(section text, value jsonb, seen integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.owner_or_refuse();
  was private.settings;
begin
  if (owner_write_settings.section in ('parts', 'limits', 'dishes', 'notice', 'look', 'plans')) is not true then
    raise exception 'wrong_section' using errcode = 'PT422';
  end if;
  if seen is null or (jsonb_typeof(owner_write_settings.value) = 'object') is not true
      or octet_length(owner_write_settings.value::text) > 32768 then
    raise exception 'wrong_value' using errcode = 'PT422';
  end if;
  -- One writer of a section at a time, also when the section has no row yet.
  perform pg_advisory_xact_lock(hashtextextended('kucino settings ' || owner_write_settings.section, 0));
  select * into was from private.settings s where s.section = owner_write_settings.section for update;
  if coalesce(was.revision, 0) <> seen then
    raise exception 'revision_conflict' using errcode = 'PT409';
  end if;
  if was.value = owner_write_settings.value then
    return was.revision;
  end if;
  if owner_write_settings.section = 'plans' and lower(owner_write_settings.value ->> 'required') = 'true'
      and lower(coalesce(was.value ->> 'required', '')) <> 'true'
      and not exists (select from private.shop_door d where d.proven_at is not null) then
    raise exception 'no_purchase_yet' using errcode = 'PT409';
  end if;
  insert into private.settings as s (section, value) values (owner_write_settings.section, owner_write_settings.value)
    on conflict on constraint settings_pkey
    do update set value = excluded.value, revision = s.revision + 1, updated_at = now();
  insert into private.owner_log (owner, what, subject, before, after)
    values (me, 'settings_written', owner_write_settings.section, was.value, owner_write_settings.value);
  return coalesce(was.revision, 0) + 1;
end $$;

-- What the server calls. These run with the caller's own rights and only pass the call on.
create function public.shop_keep(purchase jsonb) returns text
language sql security invoker set search_path = '' as $$ select private.shop_keep(purchase) $$;
create function public.shop_find(store text, original text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.shop_find(store, original) $$;
create function public.shop_tester(person uuid) returns boolean
language sql stable security invoker set search_path = '' as $$ select private.shop_tester(person) $$;
create function public.shop_proven() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.shop_proven() $$;

-- Nobody may call anything until it is given below. The four are given to a guest, because the
-- server comes as one; what lets it in is the secret, checked inside each. A signed-in person has
-- no business here, and neither has the project's secret key.
do $$
declare
  one record;
begin
  for one in select p.oid::regprocedure as name, p.pronamespace::regnamespace::text as place, p.proname from pg_proc p
    where p.pronamespace in ('private'::regnamespace, 'public'::regnamespace) and p.proname in (
      'shop_new_writer', 'shop_or_refuse', 'shop_settle_plan', 'shop_keep', 'shop_find', 'shop_tester', 'shop_proven') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', one.name);
    if one.proname in ('shop_keep', 'shop_find', 'shop_tester', 'shop_proven') then
      execute format('grant execute on function %s to anon', one.name);
    end if;
  end loop;
end $$;
