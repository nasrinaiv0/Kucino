-- The owner console of Kucino: who the owners are, the settings, each person's plan, and the log
-- of what an owner changed. NOT applied to any hosted project by whoever wrote it.
--
-- Everything is in the schema `private`, which the Data API does not show, with row level security
-- and every right taken away. The only ways in are the functions at the end. Each of the owner's
-- begins with private.owner_or_refuse(): the caller is in the table of owners, their token says
-- that a second factor was shown (aal2), their sign-in is still there, and it was made with the
-- very authenticator this owner sat down with. The server checks the same before it asks, and is
-- not believed here: no key of Kucino's can do more than its caller.
--
-- An owner is made, and unmade, by the owner of the project in the SQL editor and nowhere else:
--   select private.owner_new('<the address>');
--   delete from private.owners where user_id = (select id from auth.users where email = '<the address>');
-- The first answers with a set-up code, once: twelve letters and digits, good for thirty minutes
-- and five tries. Until somebody has typed it at the console and shown a code of their
-- authenticator, this owner is no owner anywhere: the password alone opens nothing, and neither
-- does an authenticator that somebody set up at the project without the set-up code.
-- A lost phone: remove the old authenticator in the dashboard (Authentication, Users, the user),
-- then run the first line again. It unseats the owner and gives a new code.
-- Nothing in Kucino can write that table but the seating itself.

create table private.owners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  -- The authenticator this owner sat down with (auth.mfa_factors.id). Nothing: not seated.
  factor uuid,
  -- The set-up code: only its hash, until when it is good, and how often a wrong one was tried.
  code_hash bytea check (code_hash is null or octet_length(code_hash) = 32),
  code_until timestamptz,
  code_tries smallint not null default 0 check (code_tries between 0 and 5)
);

-- One row for each section of the settings. What a value may hold is the server's to say
-- (packages/contracts/settings.ts): it reads every value with care and falls back to the built-in
-- one where a value is missing or broken, so nothing written here can break the app. The revision
-- keeps two open consoles from writing over each other.
create table private.settings (
  section text primary key check (section in ('parts', 'limits', 'dishes', 'notice', 'look', 'plans')),
  -- The longest is the lists of dishes: 340 names three times over are 20 kB.
  value jsonb not null check (jsonb_typeof(value) = 'object' and octet_length(value::text) <= 32768),
  revision integer not null default 1 check (revision between 1 and 1000000000),
  updated_at timestamptz not null default now()
);

-- A person without a row here, or whose row has ended, is on the free plan. `gift` is given by an
-- owner. `apple` and `google` are bought in the stores: nothing in this file writes those, an owner
-- cannot change them, and the purchases themselves will have a table of their own beside this one.
create table private.plans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  source text not null check (source in ('gift', 'apple', 'google')),
  -- Nothing: no end.
  until timestamptz check (until is null or isfinite(until)),
  set_at timestamptz not null default now()
);

-- What an owner changed: when, who, what, and how it was before and after. A plan is logged with
-- the person it is about, and that is taken out when the person goes (deleted by an owner or by
-- themselves): what stays says that a plan was given, and no longer to whom. A deletion is logged
-- as "a person was deleted" and nothing else.
create table private.owner_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  -- No reference: the line stays when an owner is no owner any more, or is gone.
  owner uuid not null,
  what text not null check (what in ('settings_written', 'plan_given', 'plan_ended', 'person_deleted')),
  -- The section of the settings.
  subject text check (subject ~ '^[a-z]{1,20}$'),
  person uuid references auth.users (id) on delete set null,
  before jsonb check (before is null or octet_length(before::text) <= 32768),
  after jsonb check (after is null or octet_length(after::text) <= 32768)
);

revoke all on private.owners, private.settings, private.plans, private.owner_log from public, anon, authenticated;
alter table private.owners enable row level security;
alter table private.settings enable row level security;
alter table private.plans enable row level security;
alter table private.owner_log enable row level security;

-- The log is only ever added to. No function below changes or removes a line, nobody has a right
-- on the table, and should a later function try, these refuse it too. The one change let through
-- is the forgetting of a person described above, and it can change nothing else of a line.
-- (Whoever owns the project can switch a trigger off in the SQL editor. Nothing can prevent that.)
create function private.keep_log() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.person is null and old.person is not null
      and to_jsonb(new) - 'person' = to_jsonb(old) - 'person' then
    return new;
  end if;
  raise exception 'the log is not changed' using errcode = 'PT403';
end $$;
create trigger owner_log_kept before update or delete on private.owner_log
  for each row execute function private.keep_log();
create trigger owner_log_not_emptied before truncate on private.owner_log
  for each statement execute function private.keep_log();

-- Makes an owner, or unseats one, and answers with the set-up code (see the top). For the owner
-- of the project alone, in the SQL editor: nobody is given this. Running it again makes a new code
-- and the old one opens nothing.
create function private.owner_new(address text) returns text
language plpgsql set search_path = '' as $$
declare
  -- No I, O, 0 or 1: nothing that is read as something else.
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  -- Two random numbers of 122 bits each, stirred; twelve letters of it are 60 bits.
  seed constant bytea := sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
  who uuid;
  made text := '';
begin
  select u.id into who from auth.users u
    where lower(u.email::text) = lower(btrim(address)) and u.email_confirmed_at is not null;
  if who is null then
    raise exception 'No confirmed account has the address "%". Make it first in the dashboard: Authentication, Users, Add user, with a password and "Auto Confirm User" switched on. Then run this line again.',
      coalesce(btrim(address), '');
  end if;
  for at in 0..11 loop
    made := made || substr(letters, (get_byte(seed, at) & 31) + 1, 1);
  end loop;
  insert into private.owners as o (user_id, code_hash, code_until)
    values (who, sha256(convert_to(made, 'UTF8')), now() + interval '30 minutes')
    on conflict (user_id) do update
      set factor = null, code_hash = excluded.code_hash, code_until = excluded.code_until, code_tries = 0;
  return substr(made, 1, 4) || '-' || substr(made, 5, 4) || '-' || substr(made, 9, 4);
end $$;

-- Whether the caller, an owner who is not seated yet, brings the set-up code. A wrong one is
-- counted, and after five no code is good any more until owner_new() is run again. It answers and
-- never raises, so that the count stays written. Spaces, dashes and small letters do not matter.
create function private.owner_code(given text) returns boolean
language plpgsql set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  held private.owners;
begin
  select * into held from private.owners o where o.user_id = me for update;
  if held.user_id is null or held.factor is not null or held.code_hash is null
      or held.code_until <= now() or held.code_tries >= 5 or given is null or length(given) > 64 then
    return false;
  end if;
  if sha256(convert_to(upper(regexp_replace(given, '[^A-Za-z0-9]', '', 'g')), 'UTF8')) = held.code_hash then
    return true;
  end if;
  update private.owners o set code_tries = o.code_tries + 1 where o.user_id = me;
  return false;
end $$;

-- Asked right after the password, and again before an authenticator secret is handed out: is this
-- the owner who was given the set-up code? It opens nothing by itself.
create function private.owner_begin(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return false;
  end if;
  return private.owner_code(code);
end $$;

-- Sits the owner down: the authenticator behind THIS sign-in becomes the one that opens the
-- console, and the set-up code is used up. It needs the code once more, a token that says a second
-- factor was shown, and a sign-in that the project itself made with a confirmed authenticator of
-- this very person.
create function private.owner_seat(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  said constant jsonb := auth.jwt();
  shown uuid;
begin
  if me is null or coalesce((said ->> 'is_anonymous')::boolean, false) or said ->> 'aal' is distinct from 'aal2' then
    return false;
  end if;
  select s.factor_id into shown from auth.sessions s
    join auth.mfa_factors f on f.id = s.factor_id and f.user_id = me and f.status::text = 'verified'
    where s.user_id = me and s.id::text = said ->> 'session_id';
  if shown is null or not private.owner_code(code) then
    return false;
  end if;
  update private.owners o set factor = shown, code_hash = null, code_until = null, code_tries = 0
    where o.user_id = me;
  return true;
end $$;

-- Who may use the console. One refusal for everybody else, whatever they lack: a guest, a
-- signed-in person, an owner whose token has no second factor, an owner who is not seated, an
-- owner whose sign-in was made with another authenticator than the one they sat down with (or with
-- one that is gone), an owner who was taken off the table (their token lives up to an hour longer
-- and opens nothing here), an owner who signed out or was deleted, and a token made with the
-- project's secret key, which names no person.
create function private.owner_or_refuse() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  me uuid := auth.uid();
  said jsonb := auth.jwt();
begin
  if me is null
      or coalesce((said ->> 'is_anonymous')::boolean, false)
      or said ->> 'aal' is distinct from 'aal2'
      or not exists (
        select from private.owners o
          join auth.sessions s on s.user_id = o.user_id and s.factor_id = o.factor
          join auth.mfa_factors f on f.id = o.factor and f.user_id = o.user_id and f.status::text = 'verified'
        where o.user_id = me and s.id::text = said ->> 'session_id') then
    raise exception 'no_owner' using errcode = 'PT403';
  end if;
  return me;
end $$;

-- Where the caller stands on the table of owners, said to the caller alone and before the second
-- factor: 'seated', 'unseated' (the set-up code is still to be shown) or 'none'. The server asks
-- it right after the password, to send everybody else away with the answer a wrong password gets.
-- It opens nothing.
create function private.owner_known() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when o.factor is null then 'unseated' else 'seated' end from private.owners o
    where o.user_id = auth.uid() and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true
  ), 'none')
$$;

-- THE ONE PLACE where a plan is set. Today only a gift comes through here (below). A purchase
-- that a server has verified with the store is to come through here as well, by a way that no
-- page can reach: that way is not built, and nobody is given this function.
create function private.set_plan(person uuid, source text, until timestamptz) returns void
language sql set search_path = '' as $$
  insert into private.plans as p (user_id, source, until) values (person, source, until)
    on conflict (user_id) do update set source = excluded.source, until = excluded.until, set_at = now()
$$;

-- After a gift was given or ended: what the person bought counts again, at once. The purchases
-- are kept by the migration after this one; where it is not there, there is nothing to count.
create function private.plan_settled(person uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if to_regprocedure('private.shop_settle_plan(uuid)') is not null then
    execute 'select private.shop_settle_plan($1)' using person;
  end if;
end $$;

-- What the console sees of people: the address, when they joined and last came, the plan, and
-- how MANY hearts and meals. Never which dishes. Fifty at a time, in the order of the address.
create function private.people(starts text, after_email text, after_id uuid, just uuid)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language sql stable set search_path = '' as $$
  select u.id, u.email::text, u.created_at, u.last_sign_in_at,
    exists (select from private.owners o where o.user_id = u.id),
    case when p.user_id is not null and (p.until is null or p.until > now()) then 'premium' else 'free' end,
    p.source, p.until,
    (select count(*) from public.hearts h where h.user_id = u.id),
    (select count(*) from public.cooking_history m where m.user_id = u.id)
  from auth.users u left join private.plans p on p.user_id = u.id
  where u.email is not null
    and case when just is not null then u.id = just else starts_with(u.email::text, starts) end
    and (after_email is null or (u.email::text collate "C", u.id) > (after_email collate "C", after_id))
  order by u.email::text collate "C", u.id
  limit 50
$$;

create function private.owner_people(starts text, after_email text, after_id uuid)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.owner_or_refuse();
  if starts is null or length(starts) > 254 or (after_email is null) <> (after_id is null) then
    raise exception 'wrong_search' using errcode = 'PT422';
  end if;
  return query select * from private.people(lower(starts), after_email, after_id, null);
end $$;

create function private.owner_person(person uuid)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.owner_or_refuse();
  if person is null or not exists (select from auth.users u where u.id = person and u.email is not null) then
    raise exception 'no_such_person' using errcode = 'PT404';
  end if;
  return query select * from private.people('', null, null, person);
end $$;

-- Gives Premium as a gift, or changes when a gift ends. A plan that was bought and still runs is
-- the store's: it is shown, and not changed here. Ten years in hours: see finish_cooking().
create function private.owner_give_plan(person uuid, ends timestamptz)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.owner_or_refuse();
  was private.plans;
begin
  perform from auth.users u where u.id = person and u.email is not null for key share;
  if not found then
    raise exception 'no_such_person' using errcode = 'PT404';
  end if;
  if ends <= now() or ends > now() + interval '87600 hours' or not isfinite(ends) then
    raise exception 'wrong_time' using errcode = 'PT422';
  end if;
  -- One at a time for each person, with the shop (shop_settle_plan): a gift and a purchase that
  -- arrive together are written one after the other, and the gift never over a bought plan.
  perform pg_advisory_xact_lock(hashtextextended('kucino plan ' || person::text, 0));
  select * into was from private.plans p where p.user_id = person for update;
  if was.source <> 'gift' and (was.until is null or was.until > now()) then
    raise exception 'bought' using errcode = 'PT409';
  end if;
  perform private.set_plan(person, 'gift', ends);
  perform private.plan_settled(person);
  insert into private.owner_log (owner, what, person, before, after) values (me, 'plan_given', person,
    case when was.user_id is not null then jsonb_build_object('source', was.source, 'until', was.until) end,
    jsonb_build_object('source', 'gift', 'until', ends));
  return query select * from private.people('', null, null, person);
end $$;

-- Ends a gift now. Asked twice it ends once, and is logged once.
create function private.owner_end_plan(person uuid)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.owner_or_refuse();
  was private.plans;
begin
  perform from auth.users u where u.id = person and u.email is not null for key share;
  if not found then
    raise exception 'no_such_person' using errcode = 'PT404';
  end if;
  -- One at a time for each person, with the shop (shop_settle_plan): a gift and a purchase that
  -- arrive together are written one after the other, and the gift never over a bought plan.
  perform pg_advisory_xact_lock(hashtextextended('kucino plan ' || person::text, 0));
  select * into was from private.plans p where p.user_id = person for update;
  if was.source <> 'gift' then
    raise exception 'bought' using errcode = 'PT409';
  end if;
  if was.user_id is not null then
    delete from private.plans p where p.user_id = person;
    perform private.plan_settled(person);
    insert into private.owner_log (owner, what, person, before) values (me, 'plan_ended', person,
      jsonb_build_object('source', was.source, 'until', was.until));
  end if;
  return query select * from private.people('', null, null, person);
end $$;

-- Deletes a person and, through the references, every row of theirs. The owner types the address
-- once more, and it is compared here as well. Not an owner (take them off the table first), and
-- not somebody whose bought plan still runs: the store would go on charging for an account that
-- is gone. That person can delete the account themselves, in the app.
create function private.owner_delete_person(person uuid, typed text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.owner_or_refuse();
  address text;
begin
  select u.email::text into address from auth.users u where u.id = person and u.email is not null for update;
  if not found then
    raise exception 'no_such_person' using errcode = 'PT404';
  end if;
  if typed is distinct from address then
    raise exception 'wrong_address' using errcode = 'PT422';
  end if;
  if exists (select from private.owners o where o.user_id = person) then
    raise exception 'is_owner' using errcode = 'PT409';
  end if;
  if exists (select from private.plans p
      where p.user_id = person and p.source <> 'gift' and (p.until is null or p.until > now())) then
    raise exception 'bought' using errcode = 'PT409';
  end if;
  delete from auth.users u where u.id = person;
  insert into private.owner_log (owner, what) values (me, 'person_deleted');
end $$;

-- The settings as everybody may read them: they say what the app shows, and hold no secret.
create function private.read_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.section, s.value), '{}'::jsonb) from private.settings s
$$;

create function private.owner_settings()
returns table (section text, value jsonb, revision integer, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.owner_or_refuse();
  return query select s.section, s.value, s.revision, s.updated_at from private.settings s order by s.section;
end $$;

-- Writes one section. `seen` is the revision the console read (0: the section was never written),
-- and a console that read an older one is refused and has to look again. Answers with the new
-- revision. A value that changes nothing is neither written nor logged.
--
-- "Plans are required" cannot be switched on before a purchase was verified with a store: there
-- would be nothing to buy, and everybody would be locked out after their free days.
create function private.owner_write_settings(section text, value jsonb, seen integer) returns integer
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
      and not exists (select from private.plans p where p.source in ('apple', 'google')) then
    raise exception 'no_purchase_yet' using errcode = 'PT409';
  end if;
  insert into private.settings as s (section, value) values (owner_write_settings.section, owner_write_settings.value)
    on conflict on constraint settings_pkey
    do update set value = excluded.value, revision = s.revision + 1, updated_at = now();
  insert into private.owner_log (owner, what, subject, before, after)
    values (me, 'settings_written', owner_write_settings.section, was.value, owner_write_settings.value);
  return coalesce(was.revision, 0) + 1;
end $$;

-- The log, newest first, fifty lines at a time. Addresses are looked up when it is read: of an
-- owner or a person who is gone there is none.
create function private.owner_log_read(before_id bigint)
returns table (id bigint, at timestamptz, owner text, what text, subject text, person text, before jsonb, after jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.owner_or_refuse();
  return query
    select l.id, l.at, o.email::text, l.what, l.subject, p.email::text, l.before, l.after
    from private.owner_log l
      left join auth.users o on o.id = l.owner
      left join auth.users p on p.id = l.person
    where before_id is null or l.id < before_id
    order by l.id desc
    limit 50;
end $$;

-- A signed-in person's own plan, and when they joined: the app counts the free days from the
-- earlier of that and the first day on the device. A plan that has ended is the free plan.
create function private.my_plan()
returns table (plan text, source text, until timestamptz, joined timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'sign_in' using errcode = 'PT401';
  end if;
  return query
    select case when p.user_id is null then 'free' else 'premium' end, p.source, p.until, u.created_at
    from auth.users u
      left join private.plans p on p.user_id = u.id and (p.until is null or p.until > now())
    where u.id = me;
end $$;

-- The functions above read who is signed in, lock and delete people. Whoever runs this file owns
-- them: better to stop here than to find out at the first call.
do $$
begin
  if not has_table_privilege(current_user, 'auth.sessions', 'select')
      or not has_table_privilege(current_user, 'auth.mfa_factors', 'select')
      or not has_table_privilege(current_user, 'auth.users', 'select')
      or not has_table_privilege(current_user, 'auth.users', 'update')
      or not has_table_privilege(current_user, 'auth.users', 'delete') then
    raise exception 'the owner of these functions may not read auth.sessions and auth.mfa_factors, or read, update and delete auth.users';
  end if;
end $$;

-- What the server calls. These run with the caller's own rights and only pass the call on.
create function public.kucino_settings() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.read_settings() $$;
create function public.my_plan()
returns table (plan text, source text, until timestamptz, joined timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.my_plan() $$;
create function public.owner_known() returns text
language sql stable security invoker set search_path = '' as $$ select private.owner_known() $$;
create function public.owner_begin(code text) returns boolean
language sql security invoker set search_path = '' as $$ select private.owner_begin(code) $$;
create function public.owner_seat(code text) returns boolean
language sql security invoker set search_path = '' as $$ select private.owner_seat(code) $$;
create function public.owner_people(starts text default '', after_email text default null, after_id uuid default null)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language sql stable security invoker set search_path = '' as $$
  select * from private.owner_people(starts, after_email, after_id)
$$;
create function public.owner_person(person uuid)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language sql stable security invoker set search_path = '' as $$ select * from private.owner_person(person) $$;
create function public.owner_give_plan(person uuid, ends timestamptz default null)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language sql security invoker set search_path = '' as $$ select * from private.owner_give_plan(person, ends) $$;
create function public.owner_end_plan(person uuid)
returns table (id uuid, email text, joined timestamptz, last_seen timestamptz, owner boolean,
  plan text, source text, until timestamptz, hearts bigint, meals bigint)
language sql security invoker set search_path = '' as $$ select * from private.owner_end_plan(person) $$;
create function public.owner_delete_person(person uuid, typed text) returns void
language sql security invoker set search_path = '' as $$ select private.owner_delete_person(person, typed) $$;
create function public.owner_settings()
returns table (section text, value jsonb, revision integer, updated_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.owner_settings() $$;
create function public.owner_write_settings(section text, value jsonb, seen integer) returns integer
language sql security invoker set search_path = '' as $$ select private.owner_write_settings(section, value, seen) $$;
create function public.owner_log(before_id bigint default null)
returns table (id bigint, at timestamptz, owner text, what text, subject text, person text, before jsonb, after jsonb)
language sql stable security invoker set search_path = '' as $$ select * from private.owner_log_read(before_id) $$;

-- Nobody may call anything until it is given below. Named one by one: taking every right off the
-- whole schema would take away what the first migration gave.
do $$
declare
  one record;
begin
  for one in select p.oid::regprocedure as name from pg_proc p
    where (p.pronamespace = 'private'::regnamespace and p.proname in ('keep_log', 'owner_or_refuse', 'owner_known',
        'owner_new', 'owner_code', 'owner_begin', 'owner_seat', 'plan_settled',
        'set_plan', 'people', 'owner_people', 'owner_person', 'owner_give_plan', 'owner_end_plan',
        'owner_delete_person', 'read_settings', 'owner_settings', 'owner_write_settings', 'owner_log_read', 'my_plan'))
      or (p.pronamespace = 'public'::regnamespace and p.proname in ('kucino_settings', 'my_plan', 'owner_known',
        'owner_begin', 'owner_seat',
        'owner_people', 'owner_person', 'owner_give_plan', 'owner_end_plan', 'owner_delete_person',
        'owner_settings', 'owner_write_settings', 'owner_log')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', one.name);
    -- The inner ones (keep_log, owner_or_refuse, owner_new, owner_code, set_plan, plan_settled, people) are given to nobody.
    if one.name::text ~ '^(private\.)?(owner_known|owner_begin|owner_seat|owner_people|owner_person|owner_give_plan|owner_end_plan|owner_delete_person|owner_settings|owner_write_settings|owner_log_read|owner_log|my_plan)\(' then
      execute format('grant execute on function %s to authenticated', one.name);
    end if;
  end loop;
end $$;
-- A guest reads the settings, and nothing else in the schema: every other thing in it is closed.
grant usage on schema private to anon;
grant execute on function private.read_settings(), public.kucino_settings() to anon, authenticated;
