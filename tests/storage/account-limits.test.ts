/**
 * What the third independent review found in the writing allowance (supabase/migrations), each as
 * the request that got past it. On a Postgres made for this test and thrown away after it.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cluster } from './cluster.ts'

const { psql, options } = cluster()
const PERSON = '00000000-0000-4000-8000-0000000000ad'
const AS = `select set_config('request.jwt.claims', '{"sub":"${PERSON}","role":"authenticated"}', false) \\gset ignored_
set role authenticated;`
const last = (said: string) => said.trim().split('\n').at(-1)
const born = () => psql(`insert into auth.users (id) values ('${PERSON}')`)
// What a person tried is counted by the clock alone, and a test cannot wait an hour.
const gone = () =>
  psql(`delete from auth.users where id = '${PERSON}';
    select count(setval(c.oid, 1)) from pg_class c
      where c.relnamespace = 'private'::regnamespace and c.relkind = 'S' and c.relname ~ '^tried_'`)
/** Tries one statement so often, each on its own as the Data API sends it, and says how each ended. */
const TRIED = (times: number, statement: string) => `
${AS}
do $$
declare
  ended text := '';
begin
  for n in 1..${times} loop
    begin
      ${statement}
      ended := ended || ' kept';
    exception when others then
      ended := ended || ' ' || sqlstate;
    end;
    commit;
  end loop;
  perform set_config('probe.ended', ltrim(ended), false);
end $$;
reset role;
select current_setting('probe.ended');`
/** How much this person has tried to write this hour, in halves of a kilobyte, and one more. */
const tried = () => Number(psql(`select private.count_trying('${PERSON}', 1)`))

/**
 * A row far beyond any limit of its table was counted as tried, with its whole size, before the
 * table's own limit refused it: two requests of 15 MB each used up what a person may try in an
 * hour, and their own next cooking was refused.
 */
test('a row too big for any table is refused before it is counted', options, (t) => {
  born()
  t.after(gone)
  const HUGE = `insert into public.hearts (recipe_id, version, dish) values (repeat('y', 15000000), '1', 'x');`
  assert.equal(last(psql(TRIED(4, HUGE))), '23514 23514 23514 23514')
  const GROWN = `update public.cooking_sessions set revision = revision + 1,
    data = jsonb_build_object('a', repeat('y', 15000000)) where id = md5('open')::uuid;`
  psql(`${AS}
    insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('open')::uuid, 'adobo', '1', 'paused', '{}');`)
  assert.equal(last(psql(TRIED(4, GROWN))), '23514 23514 23514 23514')
  // One cooking begun and this very question: nothing else was counted, and nothing was kept.
  const counted = tried()
  assert.ok(counted <= 8, `${counted} halves of a kilobyte were counted as tried`)
  assert.equal(psql(`select spent < 4096 from private.written where user_id = '${PERSON}'`).trim(), 't')
})

test(
  'the biggest row a table takes still goes in, and one just over the limit is not counted',
  options,
  (t) => {
    born()
    t.after(gone)
    // 65,536 bytes of text is the most a cooking may hold.
    const FULL = `insert into public.cooking_sessions (id, recipe_id, version, state, data)
    values (gen_random_uuid(), 'adobo', '1', 'paused', jsonb_build_object('a', repeat('y', 65536 - 9)));`
    assert.equal(last(psql(TRIED(1, FULL))), 'kept')
    const before = tried()
    const OVER = `insert into public.hearts (recipe_id, version, dish) values (repeat('y', 131072), '1', 'x');`
    assert.equal(last(psql(TRIED(3, OVER))), '23514 23514 23514')
    assert.equal(tried(), before + 1)
  },
)

/** The number the migration and the review request give for how many requests fill a person's sequences. */
test('rows as big as are still counted fill what a person may try in about 250 requests', options, (t) => {
  born()
  t.after(gone)
  const ALMOST = `insert into public.hearts (recipe_id, version, dish) values (repeat('y', 130000), '1', 'x');`
  const ended = last(psql(TRIED(300, ALMOST)))?.split(' ') ?? []
  const counted = ended.indexOf('PT429')
  t.diagnostic(`${counted} requests of 130 kB were counted before the next was refused`)
  assert.ok(counted >= 240 && counted <= 260, `${counted}`)
  assert.deepEqual([...new Set(ended)], ['23514', 'PT429'])
})

/**
 * The hour of the allowance was cut off in the time zone of the request, and the Data API lets a
 * caller choose that (Prefer: timezone=Asia/Kolkata). Half an hour off is another hour, in which
 * nothing was spent yet: the 16 MiB of an hour could be had twice.
 */
test('the hour of the allowance is the same in every time zone a caller may ask for', options, (t) => {
  born()
  t.after(gone)
  const HEART = (dish: string) =>
    `insert into public.hearts (recipe_id, version, dish) values ('${dish}', '1', '${dish}');`
  psql(`${AS}
    set timezone = 'Asia/Kolkata';
    ${HEART('adobo')}`)
  const hour = `select hour = date_trunc('hour', now(), 'UTC') from private.written where user_id = '${PERSON}'`
  assert.equal(psql(hour).trim(), 't')
  // All of this hour's allowance is spent. No time zone makes it a new hour.
  psql(`update private.written set spent = 16777216 where user_id = '${PERSON}'`)
  for (const zone of ['UTC', 'Asia/Kolkata', 'Asia/Kathmandu', 'America/St_Johns', 'Pacific/Kiritimati'])
    assert.equal(last(psql(`set timezone = '${zone}';\n${TRIED(1, HEART('sinigang'))}`)), 'PT429', zone)
})

/** A year is not the same length in every time zone either: the oldest meal is told in hours. */
test('how old a meal may be does not depend on the time zone', options, (t) => {
  born()
  t.after(gone)
  const FINISH = (
    ago: string,
  ) => `perform public.finish_cooking(md5('open')::uuid, md5('meal')::uuid, 'adobo', '2', '{}',
    now() - interval '${ago}');`
  psql(`${AS}
    insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('open')::uuid, 'adobo', '1', 'paused', '{}');`)
  for (const zone of ['UTC', 'America/St_Johns', 'Pacific/Kiritimati'])
    assert.equal(
      last(psql(`set timezone = '${zone}';\n${TRIED(1, FINISH('8760 hours 1 minute'))}`)),
      'PT422',
      zone,
    )
  assert.equal(last(psql(TRIED(1, FINISH('8759 hours')))), 'kept')
})

/**
 * A finish with a dish that has no proper name was refused by the history's own check, after the
 * cooking was written as finished: undone, and its old copy left behind uncounted.
 */
test('a finish that the history would refuse is refused before the cooking is written', options, (t) => {
  born()
  t.after(gone)
  psql(`${AS}
    insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('open')::uuid, 'adobo', '1', 'paused', '{}');`)
  const size = () => Number(psql(`select pg_total_relation_size('public.cooking_sessions')`))
  const before = size()
  const FINISH = (meal: string, dish: string, portions: string) =>
    `perform public.finish_cooking(md5('open')::uuid, ${meal}, ${dish}, ${portions}, '{}');`
  const each = (statement: string) => [...new Set(last(psql(TRIED(500, statement)))?.split(' '))]
  assert.deepEqual(each(FINISH(`md5('meal')::uuid`, `'Not A Dish'`, `'2'`)), ['23514'])
  assert.deepEqual(each(FINISH(`md5('meal')::uuid`, `'adobo'`, `'a lot'`)), ['23514'])
  assert.deepEqual(each(FINISH(`md5('meal')::uuid`, 'null', `'2'`)), ['23514'])
  assert.deepEqual(each(FINISH('null', `'adobo'`, `'2'`)), ['23514'])
  // Postgres may add a page or two of its own book-keeping while it tidies.
  assert.ok(size() - before <= 65536, `the cookings grew by ${size() - before} bytes`)
  assert.equal(psql(`select state from public.cooking_sessions where user_id = '${PERSON}'`).trim(), 'paused')
})

test('the tests leave nothing behind', options, () => {
  assert.equal(psql('select count(*) from auth.users').trim(), '0')
})
