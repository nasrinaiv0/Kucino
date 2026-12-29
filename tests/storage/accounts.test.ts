/**
 * The tables of signed-in people (supabase/migrations), tried on a Postgres made for this test and
 * thrown away after it. The real project is never touched: nothing here knows its address.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { cluster } from './cluster.ts'

const { psql, options } = cluster()

test('a person reaches their own things, a guest reaches none, and nobody reaches another’s', options, () => {
  assert.match(psql(readFileSync('supabase/tests/accounts.sql', 'utf8')), /all kept/)
})
/**
 * What the security review did: one signed-in person rewrites their plan and all their hearts as
 * fast as the database takes it, every write kept (committed), so nothing is undone. It took the
 * database past 500 MB. Says how it ended, how often each went well, and what the database weighs.
 */
const PERSON = '00000000-0000-4000-8000-0000000000aa'
const REWRITING = `
select set_config('request.jwt.claims', '{"sub":"${PERSON}","role":"authenticated"}', false);
set role authenticated;
insert into public.week_plans (days) values ('{}');
insert into public.hearts (recipe_id, version, dish) select 'dish' || n, '1', 'dish' from generate_series(1, 40) n;
do $$
declare
  plans int := 0;
  hearts int := 0;
begin
  loop
    begin
      update public.week_plans set revision = revision + 1, days = jsonb_build_object('a',
        (select string_agg(md5(random()::text), '') from generate_series(1, 120)));
      plans := plans + 1;
      update public.hearts set saved_at = now();
      hearts := hearts + 1;
    exception when others then
      perform set_config('probe.ended', concat_ws(' ', sqlstate, plans, hearts), false);
      exit;
    end;
    commit;
    exit when plans >= 100000;
  end loop;
end $$;
reset role;
select current_setting('probe.ended', true);`
// What a person tried is counted by the clock alone, and a test cannot wait an hour.
const gone = () =>
  psql(`delete from auth.users where id = '${PERSON}';
    select count(setval(c.oid, 1)) from pg_class c
      where c.relnamespace = 'private'::regnamespace and c.relkind = 'S' and c.relname ~ '^tried_'`)
const megabytes = () => Number(psql('select pg_database_size(current_database())')) / 2 ** 20

test(
  'a person who rewrites plan and hearts without end is stopped, and the database stays small',
  options,
  (t) => {
    psql(`insert into auth.users (id) values ('${PERSON}')`)
    t.after(gone)
    const before = megabytes()
    const [code, plans, hearts] = psql(REWRITING).trim().split('\n').at(-1)?.split(' ') ?? []
    const grown = megabytes() - before
    t.diagnostic(
      `${plans} plans and ${hearts} times 40 hearts rewritten, then ${code}: ${grown.toFixed(1)} MB more`,
    )
    assert.equal(code, 'PT429')
    assert.ok(Number(plans) > 250 && Number(hearts) > 250, 'an honest heavy hour has to fit')
    // The allowance is 16 MiB an hour. Twice that is room for indexes and for what is not tidied yet.
    assert.ok(grown < 32, `the database grew by ${grown.toFixed(1)} MB`)
  },
)

/**
 * A statement that is refused is undone, and what it wrote before the refusal stays behind
 * uncounted. So nothing may be written before a refusal: here an eleventh cooking of 64 kB and a
 * cooking begun twice, each tried 1000 times. (Before, 3000 of them in ten seconds were 190 MB.)
 */
const BIG = `jsonb_build_object('a', (select string_agg(md5(random()::text), '') from generate_series(1, 2000)))`
const REFUSED = `
select set_config('request.jwt.claims', '{"sub":"${PERSON}","role":"authenticated"}', false);
set role authenticated;
do $$
declare
  refused int := 0;
begin
  for n in 1..10 loop
    insert into public.cooking_sessions (id, recipe_id, version, state, data)
      values (md5('open' || n)::uuid, 'adobo', '1', 'paused', '{}');
  end loop;
  commit;
  for n in 1..2000 loop
    begin
      insert into public.cooking_sessions (id, recipe_id, version, state, data)
        values (case when n % 2 = 0 then gen_random_uuid() else md5('open1')::uuid end, 'adobo', '1', 'paused', ${BIG});
      raise exception 'kept after all';
    exception when sqlstate 'PT422' or sqlstate '23505' then
      refused := refused + 1;
    end;
    commit;
  end loop;
  perform set_config('probe.ended', refused::text, false);
end $$;
reset role;
select current_setting('probe.ended', true);`

test('what is refused was not written first', options, (t) => {
  psql(`insert into auth.users (id) values ('${PERSON}')`)
  t.after(gone)
  const before = megabytes()
  const refused = psql(REFUSED).trim().split('\n').at(-1)
  const grown = megabytes() - before
  t.diagnostic(`${refused} writes of 64 kB refused: ${grown.toFixed(1)} MB more`)
  assert.equal(refused, '2000')
  assert.ok(grown < 8, `the database grew by ${grown.toFixed(1)} MB`)
})
/**
 * What the second attack did: a write that passes every check and is then undone by the caller.
 * The Data API undoes the whole statement when its answer cannot be made (here: the name of the
 * dish asked for as a number), and an allowance counted in the same statement is undone with it.
 * 26,603 of these in a minute took the database from 9 MB to 1832 MB. Tried here exactly so, each
 * in a statement of its own, until the database refuses, and then 300 times more.
 */
const UNDONE = (statement: string) => `
select set_config('request.jwt.claims', '{"sub":"${PERSON}","role":"authenticated"}', false);
set role authenticated;
do $$
declare
  undone int := 0;
  refused int := 0;
begin
  for n in 1..60000 loop
    begin
      ${statement}
      raise exception 'kept after all';
    exception when sqlstate '22P02' then
      undone := undone + 1;
    when sqlstate 'PT429' then
      refused := refused + 1;
    end;
    commit;
    exit when refused >= 300;
  end loop;
  perform set_config('probe.ended', concat_ws(' ', undone, refused), false);
end $$;
reset role;
select current_setting('probe.ended', true);`
// As the Data API sends a write: the rows first, and the answer made from what they returned.
const COOKING = `execute $q$ with written as (
    insert into public.cooking_sessions (id, recipe_id, version, state, data)
      values (gen_random_uuid(), 'adobo', '1', 'in_progress', ${BIG}) returning recipe_id)
    select recipe_id::int from written $q$;`
const HEARTS = `execute $q$ with written as (
    insert into public.hearts (recipe_id, version, dish)
      select 'dish' || h, '1', 'dish' from generate_series(1, 40) h returning dish)
    select dish::int from written $q$;`
const undone = (statement: string) => {
  const before = megabytes()
  const [written, refused] = psql(UNDONE(statement)).trim().split('\n').at(-1)?.split(' ') ?? []
  return { written: Number(written), refused: Number(refused), grown: megabytes() - before }
}

test('a cooking that is written and then undone by the caller is counted all the same', options, (t) => {
  psql(`insert into auth.users (id) values ('${PERSON}')`)
  t.after(gone)
  const { written, refused, grown } = undone(COOKING)
  t.diagnostic(`${written} cookings of 64 kB written and undone, then refused: ${grown.toFixed(1)} MB more`)
  assert.equal(refused, 300, 'it is never refused')
  assert.ok(written >= 240 && written <= 520, `${written} went through`)
  assert.ok(grown < 48, `the database grew by ${grown.toFixed(1)} MB`)
  // Nothing was kept, so the count of kept writes knows nothing. The other one has to.
  assert.equal(psql(`select count(*) from private.written where user_id = '${PERSON}'`).trim(), '0')
  assert.equal(psql(`select count(*) from public.cooking_sessions`).trim(), '0')
})
test('hearts written and undone, over and over, are counted too', options, (t) => {
  psql(`insert into auth.users (id) values ('${PERSON}')`)
  t.after(gone)
  const { written, refused, grown } = undone(HEARTS)
  // The answer fails at the first of the forty, so one heart is written each time.
  t.diagnostic(`${written} hearts written and undone, then refused: ${grown.toFixed(1)} MB more`)
  assert.equal(refused, 300, 'it is never refused')
  assert.ok(grown < 16, `the database grew by ${grown.toFixed(1)} MB`)
})
/**
 * A finish that is refused must not have written its meal first: the history has no allowance of
 * its own. (A) A cooking under way, finished with a meal that is logged already: refused for the
 * meal, 88,612 times in a minute, each leaving its 290 bytes. (B) Somebody whose allowance is
 * used up finishes a cooking: the meal was written, then the cooking was refused.
 */
const FINISHING = (meal: string, between: string, code: string) => `
select set_config('request.jwt.claims', '{"sub":"${PERSON}","role":"authenticated"}', false);
set role authenticated;
insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('first')::uuid, 'adobo', '1', 'paused', '{}');
select count(*) from public.finish_cooking(md5('first')::uuid, md5('meal')::uuid, 'adobo', '2', '{}');
insert into public.cooking_sessions (id, recipe_id, version, state, data) values (md5('open')::uuid, 'adobo', '1', 'paused', '{}');
reset role;
${between}
select set_config('probe.before', pg_total_relation_size('public.cooking_history')::text, false);
set role authenticated;
do $$
declare
  refused int := 0;
begin
  for n in 1..5000 loop
    begin
      perform public.finish_cooking(md5('open')::uuid, md5('${meal}')::uuid, 'adobo', '2', '{}');
      raise exception 'kept after all';
    exception when sqlstate '${code}' then
      refused := refused + 1;
    end;
    commit;
  end loop;
  perform set_config('probe.ended', refused::text, false);
end $$;
reset role;
select concat_ws(' ', current_setting('probe.ended', true),
  pg_total_relation_size('public.cooking_history') - current_setting('probe.before')::bigint,
  (select count(*) from public.cooking_history), (select state from public.cooking_sessions where id = md5('open')::uuid));`
// Postgres may add a page or two of its own book-keeping to a table while it tidies (8,192 bytes
// were seen). A meal left behind by each refusal would be a megabyte and a half.
const SLACK = 65536
const finishing = (meal: string, between: string, code: string) => {
  const [refused, grown, ...rest] =
    psql(FINISHING(meal, between, code))
      .trim()
      .split('\n')
      .at(-1)
      ?.split(' ') ?? []
  return [refused, Number(grown) <= SLACK ? 'no bigger' : `${grown} bytes bigger`, ...rest].join(' ')
}

test('a finish refused for its meal has not written the meal first', options, (t) => {
  psql(`insert into auth.users (id) values ('${PERSON}')`)
  t.after(gone)
  // Refused 5000 times, the history no bigger, one meal in it, the cooking still open.
  assert.equal(finishing('meal', '', '23505'), '5000 no bigger 1 paused')
})
test('a finish refused for the allowance has not written the meal first', options, (t) => {
  psql(`insert into auth.users (id) values ('${PERSON}')`)
  t.after(gone)
  const spent = `update private.written set spent = 16777216 where user_id = '${PERSON}';`
  assert.equal(finishing('another', spent, 'PT429'), '5000 no bigger 1 paused')
})
/** Somebody else, who did nothing, goes on writing while the first is refused. */
test('one person who is refused does not stop another', options, (t) => {
  const other = '00000000-0000-4000-8000-0000000000ab'
  psql(`insert into auth.users (id) values ('${PERSON}'), ('${other}')`)
  t.after(gone)
  t.after(() => psql(`delete from auth.users where id = '${other}'`))
  undone(COOKING)
  psql(`select set_config('request.jwt.claims', '{"sub":"${other}","role":"authenticated"}', false);
    set role authenticated;
    insert into public.hearts (recipe_id, version, dish) values ('adobo', '1', 'adobo');`)
})
test('the tests leave nothing behind', options, () => {
  assert.equal(psql('select count(*) from auth.users').trim(), '0')
})
