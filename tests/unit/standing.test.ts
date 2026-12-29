import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FREE, type Known, type PlanOf } from '../../packages/contracts/plan-of.ts'
import { DEFAULTS } from '../../packages/contracts/settings.ts'
import { type Asked, HOLDS, standing } from '../../packages/domain/standing.ts'

const DAY = 86_400_000
const NOW = Date.UTC(2027, 0, 20, 12)
const limits = { hearts: 20, days: 3 }
const required = { required: true, freeDays: 7 }
const gift = (until: number | null): PlanOf => ({ kind: 'premium', source: 'gift', until })
const known = (plan: PlanOf, age = 0, joined = NOW): Known => ({ plan, joined, at: NOW - age })
const ask = (more: Partial<Asked>): Asked => ({
  ...{ now: NOW, firstDay: NOW, accounts: true, signedIn: false, plans: DEFAULTS.plans, limits, known: null },
  ...more,
})
const on = (daysLeft: number | null, held: typeof limits | null, premium = false) => ({
  ...{ go: 'on', premium, daysLeft, limits: held },
})

test('where nobody can sign in, nobody is held to anything, whatever else is so', () => {
  for (const plans of [DEFAULTS.plans, required])
    assert.deepEqual(standing(ask({ accounts: false, plans, firstDay: NOW - 400 * DAY })), on(null, null))
})
test('while plans are not required: limits without a sign-in, none with one, and no days for anybody', () => {
  assert.deepEqual(standing(ask({ firstDay: NOW - 400 * DAY })), on(null, limits))
  assert.deepEqual(standing(ask({ signedIn: true, known: known(FREE), firstDay: NOW - 400 * DAY })), {
    ...on(null, null),
  })
  // Signed in while the project is away: still no limit, and still not Premium.
  assert.deepEqual(standing(ask({ signedIn: true })), on(null, null))
})
test('once plans are required, seven days with limits, signed in or not, then a plan', () => {
  const days = (ago: number, more: Partial<Asked> = {}) =>
    standing(ask({ plans: required, firstDay: NOW - ago, ...more }))
  assert.deepEqual(days(0), on(7, limits))
  assert.deepEqual(days(DAY - 1), on(7, limits))
  assert.deepEqual(days(DAY), on(6, limits))
  assert.deepEqual(days(7 * DAY - 1), on(1, limits))
  assert.deepEqual(days(7 * DAY), { go: 'plan', premium: false, daysLeft: 0, limits })
  assert.deepEqual(days(400 * DAY).go, 'plan')
  // Signing in does not lift the limits and does not lengthen the days.
  assert.deepEqual(days(2 * DAY, { signedIn: true, known: known(FREE) }), on(5, limits))
  assert.deepEqual(days(9 * DAY, { signedIn: true, known: known(FREE) }).go, 'plan')
  // How many days there are is the owner's to say.
  assert.equal(days(2 * DAY, { plans: { required: true, freeDays: 2 } }).go, 'plan')
  assert.equal(days(29 * DAY, { plans: { required: true, freeDays: 30 } }).daysLeft, 1)
})
test('the days count from the earlier of the first day here and the day the account was made', () => {
  const told = (firstDay: number, joined: number) =>
    standing(ask({ plans: required, signedIn: true, firstDay, known: known(FREE, 0, joined) }))
  assert.equal(told(NOW, NOW - 3 * DAY).daysLeft, 4)
  assert.equal(told(NOW - 5 * DAY, NOW - DAY).daysLeft, 2)
  // A new device, or a browser that was cleared, does not begin an old account's days again.
  assert.equal(told(NOW, NOW - 30 * DAY).go, 'plan')
  // Not signed in, a cleared browser does begin again: a known limit, and nobody is tracked for it.
  assert.equal(standing(ask({ plans: required, firstDay: NOW })).daysLeft, 7)
})
test('a plan that runs lifts every limit, required or not, and an ended one does not', () => {
  for (const plans of [DEFAULTS.plans, required]) {
    const told = (plan: PlanOf) =>
      standing(ask({ plans, signedIn: true, firstDay: NOW - 90 * DAY, known: known(plan) }))
    assert.deepEqual(told(gift(null)), on(null, null, true))
    assert.deepEqual(told(gift(NOW + 1)), on(null, null, true))
    assert.deepEqual(told({ kind: 'premium', source: 'apple', until: NOW + DAY }), on(null, null, true))
    assert.equal(told(gift(NOW)).premium, false)
    assert.equal(told(gift(NOW - DAY)).premium, false)
  }
  assert.equal(
    standing(ask({ plans: required, signedIn: true, firstDay: NOW - 90 * DAY, known: known(gift(NOW)) })).go,
    'plan',
  )
  // A plan belongs to a signed-in person: what a device remembers of one opens nothing signed out.
  assert.deepEqual(
    standing(ask({ plans: required, firstDay: NOW - 90 * DAY, known: known(gift(null)) })).go,
    'plan',
  )
})
test('while the project does not answer, its last answer holds for three days and no longer', () => {
  const told = (plan: PlanOf, age: number) =>
    standing(ask({ plans: required, signedIn: true, firstDay: NOW - 90 * DAY, known: known(plan, age) }))
  assert.deepEqual(told(gift(null), HOLDS), on(null, null, true))
  // Then nobody is told to buy a plan they may have: a plain "try again".
  assert.deepEqual(told(gift(null), HOLDS + 1), { go: 'retry', premium: false, daysLeft: 0, limits })
  // A plan that ends during the outage ends: the last answer said when.
  assert.equal(told(gift(NOW - 1), DAY).go, 'plan')
  // "Free" three days ago is no proof either: they may have bought since.
  assert.equal(told(FREE, HOLDS).go, 'plan')
  assert.equal(told(FREE, HOLDS + 1).go, 'retry')
  // Signed in, and the project never answered at all.
  assert.equal(standing(ask({ plans: required, signedIn: true, firstDay: NOW - 90 * DAY })).go, 'retry')
  assert.deepEqual(standing(ask({ plans: required, signedIn: true, firstDay: NOW - DAY })), on(6, limits))
})
test('a clock that was set back gives no more than the free days', () => {
  assert.deepEqual(standing(ask({ plans: required, firstDay: NOW + 40 * DAY })), on(7, limits))
  // An answer "from the future" is as fresh as one from now.
  const ahead = { plan: gift(null), joined: NOW, at: NOW + 40 * DAY }
  assert.equal(standing(ask({ plans: required, signedIn: true, known: ahead })).premium, true)
})
test('no limit at all is the owner’s to set', () => {
  const none = { hearts: null, days: null }
  assert.deepEqual(standing(ask({ limits: none })).limits, none)
})
