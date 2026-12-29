/**
 * "Delete my account" while another device of the same person writes at that very moment. The
 * deletion holds the person and wants their rows, the write holds a row and wants the person:
 * 15 of 150 deletions failed so (40P01), and the person who pressed delete still had everything.
 * Here each meeting is made to happen for certain, by a pause where the two used to cross.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { cluster } from './cluster.ts'

const { psql, start, options } = cluster()
const PERSON = '00000000-0000-4000-8000-0000000000ac'
const AS = `select set_config('request.jwt.claims', '{"sub":"${PERSON}","role":"authenticated"}', false) \\gset ignored_
set role authenticated;`
// Where a write and a deletion crossed: between taking one's own row and asking for the person.
const PAUSES = `
create function public.pause() returns trigger language plpgsql as $$
begin
  perform pg_sleep(0.4);
  return coalesce(new, old);
end $$;
create trigger hearts_pause before insert or delete on public.hearts for each row execute function public.pause();
create trigger cooking_sessions_pause before update on public.cooking_sessions for each row execute function public.pause();
create trigger cooking_history_pause before insert on public.cooking_history for each row execute function public.pause();`
const WRITES = {
  'a heart given': `insert into public.hearts (recipe_id, version, dish) values ('sinigang', '1', 'sinigang');`,
  'a cooking moved on': `update public.cooking_sessions set revision = 2, data = '{"step":2}' where id = md5('open')::uuid;`,
  'a cooking finished': `select count(*) from public.finish_cooking(md5('open')::uuid, md5('meal')::uuid, 'adobo', '2', '{}');`,
}
/**
 * Taking rows away took no hold of the person first. "Erase" (every heart in one statement) and
 * "delete my account" then each take the hearts one by one, in whatever order the planner gives
 * each of them, and two different orders are a deadlock. Here each is told its order: the hearts
 * were written as b, a, and one reads them as written, the other by name.
 */
const AS_WRITTEN = 'set enable_indexscan = off; set enable_bitmapscan = off; set enable_indexonlyscan = off;'
const BY_NAME = 'set enable_seqscan = off; set enable_bitmapscan = off;'
const ERASURES = {
  'hearts erased': `${AS_WRITTEN}\ndelete from public.hearts where user_id = '${PERSON}';`,
}
const LEFT = `select (select count(*) from auth.users) + (select count(*) from public.hearts)
  + (select count(*) from public.week_plans) + (select count(*) from public.cooking_sessions)
  + (select count(*) from public.cooking_history) + (select count(*) from private.written)`

test('deleting an account does not fail because another device writes at that moment', options, async () => {
  psql(PAUSES)
  const failed: string[] = []
  for (const [name, write] of Object.entries(WRITES))
    for (const first of ['the write', 'the deletion']) {
      psql(`insert into auth.users (id) values ('${PERSON}');
        ${AS}
        insert into public.hearts (recipe_id, version, dish) values ('adobo', '1', 'adobo');
        insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('open')::uuid, 'adobo', '1', 'paused', '{}');`)
      const both = [`${AS}\n${write}`, `${AS}\nselect public.delete_my_account();`]
      if (first === 'the deletion') both.reverse()
      const one = start(both[0] ?? '')
      await sleep(150)
      const said = (await Promise.all([one, start(both[1] ?? '')])).join('\n')
      const when = `${name}, ${first} first`
      // The deletion went through, and nothing of the person is left. A late write is refused.
      const left = psql(LEFT).trim()
      const late =
        first === 'the write' ||
        name === 'a cooking moved on' ||
        /row-level security|no_such_cooking/.test(said)
      if (/deadlock/.test(said) || left !== '0' || !late)
        failed.push(`${when}: ${left} left, ${/ERROR: +(.*)/.exec(said)?.[1] ?? 'no refusal'}`)
      psql(`delete from auth.users where id = '${PERSON}'`)
    }
  assert.deepEqual(failed, [])
})

test('deleting an account does not fail because another device erases at that moment', options, async () => {
  const failed: string[] = []
  for (const [name, erase] of Object.entries(ERASURES))
    for (const first of ['the erasure', 'the deletion']) {
      psql(`insert into auth.users (id) values ('${PERSON}');
        ${AS}
        insert into public.hearts (recipe_id, version, dish) values ('b', '1', 'b');
        insert into public.hearts (recipe_id, version, dish) values ('a', '1', 'a');`)
      const both = [`${AS}\n${erase}`, `${AS}\n${BY_NAME}\nselect public.delete_my_account();`]
      if (first === 'the deletion') both.reverse()
      const one = start(both[0] ?? '')
      await sleep(150)
      const said = (await Promise.all([one, start(both[1] ?? '')])).join('\n')
      const left = psql(LEFT).trim()
      if (/ERROR/.test(said) || left !== '0')
        failed.push(`${name}, ${first} first: ${left} left, ${/ERROR: +(.*)/.exec(said)?.[1] ?? 'no error'}`)
      psql(`delete from auth.users where id = '${PERSON}'`)
    }
  assert.deepEqual(failed, [])
})
