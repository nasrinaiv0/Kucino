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

const read = (file: string) => readFileSync(file, 'utf8')
const OWNER = 'supabase/migrations/20261229090000_owner.sql'
const SHOP = 'supabase/migrations/20261229120000_shop.sql'
const paper = (name: string) => read(`docs/engineering/undo/${name}.sql`)
/** Without its own begin and commit, so that a test can take everything back afterwards. */
const undo = (name: string) => paper(name).replace(/^(begin|commit|notify pgrst, 'reload schema');$/gm, '')
/** What is there: functions, tables, whether guests may enter the schema, and one function's text. */
const THERE = `select concat_ws(' ',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('private', 'public') and p.proname ~
      '^(owner_|shop_|my_plan|kucino_settings|set_plan|plan_settled|read_settings|people|keep_log)'),
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private' and c.relname in
      ('owners', 'settings', 'plans', 'owner_log', 'purchases', 'shop_testers', 'shop_door')),
  has_schema_privilege('anon', 'private', 'usage'),
  (select md5(prosrc) from pg_proc where proname = 'owner_write_settings' and prosecdef));`
const lines = (said: string) => said.trim().split('\n')

test('the two papers that take the tables out again leave nothing behind', options, () => {
  const [before = '', between = '', after, owner, again] = lines(
    psql(`begin; set local role owner_like;
      ${THERE} ${undo('shop')}
      ${THERE} ${undo('owner')}
      ${THERE}
      -- Whatever was left would stand in the way of applying both again.
      ${read(OWNER)}
      ${THERE} ${read(SHOP)}
      ${THERE} rollback;`),
  )
  assert.match(before, /^\d\d 7 t [0-9a-f]{32}$/)
  // Without the shop everything is as the console's own migration made it, the settings' rule too.
  assert.match(between, /^\d\d 4 t [0-9a-f]{32}$/)
  assert.equal(between, owner)
  assert.notEqual(between.split(' ')[3], before.split(' ')[3])
  assert.equal(after, '0 0 f')
  assert.equal(again, before)
})
test(
  'the console is not taken out from under the shop: the paper refuses and changes nothing',
  options,
  () => {
    const before = psql(THERE)
    // As it is pasted, with its own begin and commit.
    assert.throws(() => psql(`set role owner_like;\n${paper('owner')}`), /run shop\.sql first/)
    // An editor that goes on after an error: every later line fails too, and the commit keeps nothing.
    psql(`\\set ON_ERROR_STOP 0\nset role owner_like;\n${paper('owner')}`)
    assert.equal(psql(THERE), before)
  },
)
test('the shop can still be taken out where the console went first', options, () => {
  // As the paper was before it refused: it left the shop standing without the console.
  const guard = /^do \$\$[\s\S]*?^end \$\$;$/m
  assert.match(undo('owner'), guard)
  const [broken, after, again] = lines(
    psql(`begin; set local role owner_like;
      ${undo('owner').replace(guard, '')}
      ${THERE} ${undo('shop')}
      ${THERE} ${read(OWNER)} ${read(SHOP)}
      ${THERE} rollback;`),
  )
  assert.match(broken ?? '', /^\d+ 3 f$/)
  assert.equal(after, '0 0 f')
  assert.equal(again, psql(THERE).trim())
})
