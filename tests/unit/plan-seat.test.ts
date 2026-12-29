import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seat, troubleOf, viewOf } from '../../apps/mobile/plans/seat.ts'
import { Shop, type Why } from '../../apps/mobile/plans/shop.ts'
import { FAILURES, type Order, REFUSALS } from '../../packages/contracts/shop.ts'
import { ANA, NOW } from './shop-made.ts'

// Invented price texts. No real price is written anywhere in this repository.
const MONTHLY = { plan: 'monthly', price: '¤ 1.23', period: 'month', title: 'Made-up monthly' } as const
const offers = [MONTHLY]

function open(person: string | null, status = 0) {
  const sent: Order[] = []
  let hear: (said: unknown) => void = () => {}
  let asked = 0
  let brought = 0
  const shop = new Shop({
    wire: {
      send: (order) => void sent.push(order),
      listen(heard) {
        hear = heard
        return () => {}
      },
    },
    async accept() {
      brought++
      if (status) throw Object.assign(new Error('no'), { status, code: 'internal' })
      return { plan: 'monthly', until: NOW, finish: '7', test: false }
    },
    patience: () => () => {},
  })
  const plans = seat(
    shop,
    () => person,
    () => void asked++,
  )
  return { plans, sent, say: (said: unknown) => hear(said), asked: () => asked, brought: () => brought }
}
const settled = () => new Promise((done) => setImmediate(done))

test('nobody buys or restores without having signed in, and the store is not asked', () => {
  const { plans, sent, say, asked } = open(null)
  plans.again()
  say({ plans: offers })
  plans.buy('monthly')
  plans.restore()
  assert.equal(asked(), 2)
  assert.deepEqual(sent, [{ do: 'plans' }])
})
test('a purchase goes from the price to the plan that is owned', async () => {
  const { plans, sent, say } = open(ANA)
  assert.deepEqual(plans.view(), { at: 'loading' })
  plans.again()
  say({ plans: offers })
  assert.deepEqual(plans.view(), { at: 'ready', offers })
  plans.buy('monthly')
  assert.deepEqual(plans.view(), { at: 'buying', offers })
  assert.deepEqual(sent.at(-1), { do: 'buy', plan: 'monthly', person: ANA })
  say({ bought: { store: 'apple', proof: 'a'.repeat(120) } })
  await settled()
  assert.deepEqual(plans.view(), { at: 'owned', plan: 'monthly', until: NOW })
})
test('what was paid and not looked at is brought again, never bought a second time', async () => {
  const { plans, sent, say, brought } = open(ANA, 503)
  plans.again()
  say({ plans: offers })
  plans.buy('monthly')
  say({ bought: { store: 'apple', proof: 'a'.repeat(120) } })
  await settled()
  assert.deepEqual(plans.view(), { at: 'unchecked', why: 'unverified' })
  plans.again()
  await settled()
  assert.equal(brought(), 2)
  assert.equal(sent.filter((order) => order.do === 'buy').length, 1)
})
test('without a price from the store there is nothing to press', () => {
  assert.equal(viewOf({ kind: 'offers', offers: [] }).at, 'away')
  assert.equal(viewOf({ kind: 'silent' }).at, 'away')
  assert.equal(viewOf({ kind: 'absent' }).at, 'web')
  assert.equal(viewOf({ kind: 'restoring', offers: [] }).at, 'loading')
})
test('every reason the server or the store can give has words', () => {
  const every: Why[] = [...REFUSALS, ...FAILURES, 'sign_in', 'away']
  for (const why of every) assert.ok(troubleOf(why), why)
  assert.equal(troubleOf('shop_taken'), 'taken')
  assert.equal(troubleOf('shop_expired'), 'ended')
  assert.equal(troubleOf('shop_forged'), 'invalid')
})
