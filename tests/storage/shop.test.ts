/**
 * The purchases table and its four functions (supabase/migrations), tried as every wrong caller
 * on a Postgres made for this test and thrown away after it. The real project is never touched:
 * nothing here knows its address.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { cluster } from './cluster.ts'

const { psql, options } = cluster()

test('a purchase is written only with the secret, for one account, and ends a plan at once', options, () => {
  assert.match(psql(readFileSync('supabase/tests/shop.sql', 'utf8')), /all kept/)
})
