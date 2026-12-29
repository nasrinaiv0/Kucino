-- Takes back supabase/migrations/20261229120000_shop.sql. Not a migration: it is run by hand, in
-- Supabase's SQL editor, only if the owner decides to take the shop's tables out again.
--
-- Before: take KUCINO_SHOP_WRITER out of the web host's settings and deploy, or every purchase
-- is answered with "try again later".
-- It DELETES every kept purchase, the list of testers and the hash of the shop's secret.
-- A plan that a purchase already wrote stays in private.plans until it ends.
-- It is one transaction: either all of it happens or nothing.
begin;
drop function if exists public.shop_keep(jsonb), public.shop_find(text, text), public.shop_tester(uuid),
  public.shop_proven();
drop function if exists private.shop_keep(jsonb), private.shop_find(text, text), private.shop_tester(uuid),
  private.shop_proven(), private.shop_settle_plan(uuid), private.shop_or_refuse(), private.shop_new_writer();
-- owner_write_settings as 20261229090000_owner.sql made it: "a plan is needed" wants a bought plan.
-- Only where the console's tables still are: without private.settings there is nothing to write.
do $undo$
begin
  if to_regclass('private.settings') is null then
    return;
  end if;
  execute $made$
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
  $made$;
end $undo$;
drop table if exists private.purchases, private.shop_testers, private.shop_door;
commit;
notify pgrst, 'reload schema';
