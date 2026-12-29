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
