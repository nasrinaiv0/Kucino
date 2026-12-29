/**
 * The owner console's tables and functions (supabase/migrations), tried as every wrong person on
 * a Postgres made for this test and thrown away after it. The real project is never touched:
 * nothing here knows its address.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { cluster } from './cluster.ts'

const { psql, options } = cluster()

test('the console opens to an owner with a second factor, and to nobody else', options, () => {
  assert.match(psql(readFileSync('supabase/tests/owner.sql', 'utf8')), /all kept/)
})
test('the migration that is applied already is as it was applied', () => {
  const applied = readFileSync('supabase/migrations/20261228202144_accounts.sql')
  assert.equal(
    createHash('sha256').update(applied).digest('hex'),
    'b4aa6e596da5af08baf760c3c2a978be47c3cad137357d4569f46ec32f0870c5',
  )
})

test('the two papers that take the tables out again leave nothing behind', options, () => {
  const read = (file: string) => readFileSync(file, 'utf8')
  // Without their own begin and commit, so that this test can take everything back afterwards.
  const undo = (name: string) =>
    read(`docs/engineering/undo/${name}.sql`).replace(/^(begin|commit|notify pgrst, 'reload schema');$/gm, '')
  const left = `select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('private', 'public') and p.proname ~ '^(owner_|shop_|my_plan|kucino_settings|set_plan|plan_settled|read_settings|people|keep_log)'`
  const tables = `select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private' and c.relname in
      ('owners', 'settings', 'plans', 'owner_log', 'purchases', 'shop_testers', 'shop_door')`
  const guests = `select has_schema_privilege('anon', 'private', 'usage')`
  const said = psql(`begin; set local role owner_like;
    ${left}; ${tables}; ${guests};
    ${undo('shop')}
    ${undo('owner')}
    ${left}; ${tables}; ${guests};
    -- Whatever was left would stand in the way of applying both again.
    ${read('supabase/migrations/20261229090000_owner.sql')}
    ${read('supabase/migrations/20261229120000_shop.sql')}
    ${left}; ${tables}; ${guests};
    rollback;`)
  const [before, after, again] = [0, 3, 6].map((from) =>
    said
      .trim()
      .split('\n')
      .slice(from, from + 3)
      .join(' '),
  )
  assert.match(before ?? '', /^\d\d 7 t$/)
  assert.equal(after, '0 0 f')
  assert.equal(again, before)
})
