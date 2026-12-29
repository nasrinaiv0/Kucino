-- Takes back supabase/migrations/20261229090000_owner.sql. Not a migration: it is run by hand, in
-- Supabase's SQL editor, only if the owner decides to take the console's tables out again.
--
-- Before: if the shop's tables were applied, run shop.sql of this folder first; while they are there
-- this file refuses and changes nothing. Deploy the app as it was before the console: the app of
-- today asks for the settings and for each person's plan.
-- It DELETES who the owner is, every setting, every plan and the history of what the owner did.
-- The accounts and everything people saved stay as they are.
-- It is one transaction: either all of it happens or nothing.
begin;
-- The shop writes plans through functions that go away below: without them no purchase could be kept.
do $$
begin
  if to_regclass('private.purchases') is not null then
    raise exception 'The shop''s tables are still there: run shop.sql first, then this file. Nothing was changed.';
  end if;
end $$;
drop function if exists public.kucino_settings(), public.my_plan(), public.owner_known(),
  public.owner_begin(text), public.owner_seat(text),
  public.owner_people(text, text, uuid), public.owner_person(uuid), public.owner_give_plan(uuid, timestamptz),
  public.owner_end_plan(uuid), public.owner_delete_person(uuid, text), public.owner_settings(),
  public.owner_write_settings(text, jsonb, integer), public.owner_log(bigint);
drop function if exists private.my_plan(), private.owner_log_read(bigint),
  private.owner_write_settings(text, jsonb, integer), private.owner_settings(), private.read_settings(),
  private.owner_delete_person(uuid, text), private.owner_end_plan(uuid),
  private.owner_give_plan(uuid, timestamptz), private.owner_person(uuid),
  private.owner_people(text, text, uuid), private.people(text, text, uuid, uuid),
  private.plan_settled(uuid), private.set_plan(uuid, text, timestamptz), private.owner_known(),
  private.owner_or_refuse(), private.owner_seat(text), private.owner_begin(text), private.owner_code(text),
  private.owner_new(text);
drop table if exists private.owner_log, private.plans, private.settings, private.owners;
drop function if exists private.keep_log();
-- Guests were let into the schema only to read the settings.
revoke usage on schema private from anon;
commit;
notify pgrst, 'reload schema';
