import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MemoryLedger, opens, type Purchase, settle } from '../../apps/api/shop/ledger.ts'
import { ANA, BEN, DAY, NOW } from './shop-made.ts'

const row = (more: Partial<Purchase> = {}): Purchase => ({
  store: 'apple',
  original: '1',
  person: ANA,
  plan: 'monthly',
  until: NOW + 30 * DAY,
  revoked: false,
  sandbox: false,
  seen: NOW,
  ...more,
})

test('the rule of the table: one person, the newest word, and no change for the same word', () => {
  assert.equal(settle(undefined, row()).outcome, 'kept')
  assert.deepEqual(settle(row(), row({ person: BEN, seen: NOW + 9 })), { row: row(), outcome: 'taken' })
  assert.deepEqual(settle(row(), row({ seen: NOW - 1, revoked: true })), { row: row(), outcome: 'stale' })
  assert.equal(settle(row(), row()).outcome, 'same')
  assert.equal(settle(row(), row({ seen: NOW + 5 })).outcome, 'same')
  for (const change of [{ until: NOW + 60 * DAY }, { revoked: true }, { plan: 'yearly' as const }])
    assert.deepEqual(settle(row(), row({ ...change, seen: NOW + 5 })), {
      row: row({ ...change, seen: NOW + 5 }),
      outcome: 'kept',
    })
  // Two words of one moment: a refund is not undone by the word from before it, sent again.
  const refunded = row({ revoked: true })
  assert.deepEqual(settle(refunded, row()), { row: refunded, outcome: 'stale' })
  assert.equal(settle(refunded, row({ seen: NOW + 1 })).outcome, 'kept')
  assert.equal(settle(row(), refunded).outcome, 'kept')
  // A live purchase never becomes a test purchase, nor the other way round.
  assert.equal(settle(row(), row({ sandbox: true, seen: NOW + 5 })).outcome, 'stale')
  assert.equal(settle(row({ sandbox: true }), row({ seen: NOW + 5 })).outcome, 'stale')
})

test('what opens Kucino: paid, not taken back, and a test purchase only for a tester', () => {
  assert.equal(opens(row(), NOW, false), true)
  assert.equal(opens(row({ until: NOW }), NOW, false), false)
  assert.equal(opens(row({ revoked: true }), NOW, true), false)
  assert.equal(opens(row({ sandbox: true }), NOW, false), false)
  assert.equal(opens(row({ sandbox: true }), NOW, true), true)
})

test('the same purchase under two stores is two purchases, and a stranger closes nothing', async () => {
  const ledger = new MemoryLedger()
  assert.equal(await ledger.keep(row()), 'kept')
  assert.equal(await ledger.keep(row({ store: 'google', person: BEN })), 'kept')
  assert.equal(await ledger.keep(row({ person: BEN })), 'taken')
  // Somebody else's new purchase names Ana's as the one it replaces: Ana's stays open.
  await ledger.keep(row({ store: 'google', original: '2', person: ANA, replaces: '1' }))
  assert.equal((await ledger.find('google', '1'))?.revoked, false)
  assert.equal(await ledger.proven(), true)
  assert.equal(await new MemoryLedger().proven(), false)
})
