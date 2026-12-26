import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { Planner } from '../../apps/api/plans.ts'
import { covers, foodFrom, liking, noFood, sameFood } from '../../apps/mobile/plan/food.ts'
import type { Plan } from '../../packages/contracts/plan.ts'

const planner = new Planner(readCandidates)
const body = {
  budget: { amount_minor: 90_000, currency: 'PHP' },
  adults: 2,
  kids: 0,
  meal: 'dinner',
  origin: 'any',
  place: 'PH',
  hour: 18,
  locale: 'en',
  avoid: [],
  prices: {},
  meat: null,
  menu: {},
  sort: 'value',
}

test('what is kept of a food profile is read piece by piece, and nothing else gets in', () => {
  assert.deepEqual(foodFrom(null), noFood())
  assert.deepEqual(foodFrom('milk'), noFood())
  assert.deepEqual(
    foodFrom({ allergies: ['egg', 'moon', 'milk', 'milk'], like: ['chicken', '<b>', 7], avoid: 'pork' }),
    { allergies: ['milk', 'egg'], like: ['chicken'], avoid: [], balance: false },
  )
  assert.equal(foodFrom({ balance: 'yes' }).balance, false)
  assert.equal(foodFrom({ balance: true }).balance, true)
})
test('an older answer is shown again only if it left out all that must be left out now', async () => {
  const before = await planner.plan({ ...body, allergies: ['peanut'], avoid: ['pork'] })
  assert.equal(covers(before, noFood()), true)
  assert.equal(covers(before, { allergies: ['peanut'], avoid: ['pork'] }), true)
  assert.equal(covers(before, { allergies: ['peanut', 'milk'], avoid: [] }), false)
  assert.equal(covers(before, { allergies: [], avoid: ['beef'] }), false)
  // A plan kept by a version that did not know of allergies.
  const { allergies: _, ...older } = before.request
  const plan: Plan = JSON.parse(JSON.stringify({ ...before, request: older }))
  assert.equal(covers(plan, { allergies: ['milk'], avoid: [] }), false)
  assert.equal(covers(plan, noFood()), true)
})
test('liking a food brings back what was left out of it, and nothing more', () => {
  const cards = readCandidates()
  const food = { ...noFood(), avoid: ['pork', 'dish_sinigang', 'beef'], like: ['rice'] }
  const liked = liking(food, 'pork', true, cards)
  assert.deepEqual(liked.like, ['rice', 'pork'])
  assert.deepEqual(liked.avoid, ['beef'])
  assert.deepEqual(liking(liked, 'pork', false, cards).like, ['rice'])
  assert.equal(sameFood(food, { ...food }), true)
  assert.equal(sameFood(food, liked), false)
})
