import assert from 'node:assert/strict'
import { once } from 'node:events'
import { type TestContext, test } from 'node:test'
import { app } from '../../apps/api/server.ts'

async function serving(t: TestContext) {
  const server = app({ db: ':memory:' })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const at = server.address()
  assert(at && typeof at === 'object')
  const url = `http://127.0.0.1:${at.port}`
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(url + path, {
      method: 'POST',
      headers: { origin: url, 'X-Kucino': 'recipe', 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  const signIn = async () => (await post('/v1/demo', {})).headers.get('set-cookie')?.split(';')[0] ?? ''
  return { url, post, signIn }
}

test('the planner answers a signed-in tab from this origin, and nobody else', async (t) => {
  const { url, post, signIn } = await serving(t)
  const wish = {
    budget: { amount_minor: 60_000, currency: 'PHP' },
    adults: 2,
    kids: 2,
    meal: 'auto',
    origin: 'auto',
    place: 'PH',
    hour: 12,
    locale: 'fil',
    avoid: [],
    prices: {},
    meat: null,
    menu: {},
    sort: 'value',
  }
  assert.equal((await post('/v1/plans/generate', wish)).status, 401)
  const cookie = await signIn()
  const answer = await post('/v1/plans/generate', wish, { cookie })
  assert.equal(answer.status, 200)
  const plan = await answer.json()
  assert.deepEqual([plan.meal, plan.origin, plan.eaters, plan.reader], ['lunch', 'PH', 3, 'rules'])
  assert.ok(plan.dishes.length > 0 && plan.dishes.length <= 5)
  assert.equal(plan.dishes[0].groceries[0].name.fil.length > 0, true)
  // Nothing about the household is echoed that the tab did not send, and nothing is stored.
  assert.deepEqual(Object.keys(plan.request).sort(), [
    'adults',
    'allergies',
    'avoid',
    'balance',
    'budget',
    'diet',
    'home',
    'kids',
    'like',
    'locale',
    'meal',
    'meat',
    'menu',
    'origin',
    'prices',
    'sort',
  ])
  // Next steps come with the plan, each with the change to the request that it stands for.
  assert.ok(Array.isArray(plan.suggestions) && plan.suggestions.length <= 4)
  for (const step of plan.suggestions) assert.ok(typeof step.kind === 'string' && step.change)
  for (const dish of plan.dishes) assert.ok(dish.stocked.have <= dish.stocked.of)
  // This server runs no language model, so none is offered, whatever the tab says it allows.
  assert.equal('model' in plan, false)
  const allowed = await post(
    '/v1/plans/generate',
    { ...wish, text: '700 for 3', allow: 'anthropic' },
    { cookie },
  )
  assert.equal(allowed.status, 200)
  const read = await allowed.json()
  assert.deepEqual([read.reader, 'model' in read, read.request.budget.amount_minor], ['rules', false, 70_000])
  assert.ok(!('allow' in read.request) && !('text' in read.request))
  assert.equal((await post('/v1/plans/generate', { ...wish, allow: 'someone' }, { cookie })).status, 400)
  assert.equal((await post('/v1/plans/generate', { ...wish, sort: 'home' }, { cookie })).status, 200)
  assert.equal(
    (await post('/v1/plans/generate', wish, { cookie, origin: 'https://untrusted.invalid' })).status,
    403,
  )
  assert.equal((await post('/v1/plans/generate', { ...wish, adults: 500 }, { cookie })).status, 400)
  assert.equal((await post('/v1/plans/generate', { ...wish, pad: 'x'.repeat(9000) }, { cookie })).status, 413)
  const get = await fetch(`${url}/v1/plans/generate`, { headers: { cookie } })
  assert.equal(get.status, 404)
})

test('a week is worked out for a signed-in tab from this origin, and holds no date', async (t) => {
  const { url, post, signIn } = await serving(t)
  const path = '/v1/plans/week'
  const wish = {
    budget: { amount_minor: 200_000, currency: 'PHP' },
    adults: 2,
    kids: 2,
    origin: 'auto',
    locale: 'fil',
    avoid: [],
    allergies: [],
    like: [],
    balance: false,
    prices: {},
    meat: null,
    days: [{ dinner: 'tinola' }, {}, {}, { lunch: 'stew_from_long_ago' }, {}, {}, {}],
    fill: ['breakfast', 'lunch', 'dinner'],
  }
  assert.equal((await post(path, wish)).status, 401)
  const cookie = await signIn()
  const answer = await post(path, wish, { cookie })
  assert.equal(answer.status, 200)
  const week = await answer.json()
  assert.deepEqual(Object.keys(week).sort(), [
    'area',
    'days',
    'eaters',
    'open',
    'raise',
    'request',
    'shop',
    'sources',
    'unsuited',
  ])
  assert.deepEqual(Object.keys(week.request).sort(), [
    'adults',
    'allergies',
    'avoid',
    'budget',
    'days',
    'diet',
    'home',
    'kids',
    'origin',
    'prices',
  ])
  assert.deepEqual([week.days.length, week.eaters, week.open], [7, 3, 0])
  assert.deepEqual(Object.keys(week.days[0]), ['breakfast', 'lunch', 'dinner'])
  assert.deepEqual(Object.keys(week.days[0].dinner).sort(), [
    'guessed',
    'makes',
    'portions',
    'recipeId',
    'version',
  ])
  assert.equal(week.days[0].dinner.recipeId, 'tinola')
  assert.deepEqual(week.unsuited, [{ day: 3, meal: 'lunch', recipeId: 'stew_from_long_ago', why: 'gone' }])
  assert.ok(week.shop.groceries.length > 0 && week.shop.groceries[0].name.fil)
  // Only a price says when it was published. Nothing else in the answer is a date.
  assert.doesNotMatch(JSON.stringify({ ...week, sources: {} }), /\d{4}-\d{2}-\d{2}/)
  assert.equal((await post(path, { ...wish, from: '2026-12-26' }, { cookie })).status, 400)
  assert.equal((await post(path, { ...wish, days: [] }, { cookie })).status, 400)
  assert.equal((await post(path, wish, { cookie, origin: 'https://untrusted.invalid' })).status, 403)
  assert.equal((await fetch(url + path, { headers: { cookie } })).status, 404)
  assert.equal((await post(path, { ...wish, pad: 'x'.repeat(9000) }, { cookie })).status, 413)
})
test('the longest week with the longest list to leave out fits the request limit', async (t) => {
  const { post, signIn } = await serving(t)
  const cookie = await signIn()
  const day = {
    breakfast: 'sinigang_chicken',
    lunch: 'sinigang_chicken',
    dinner: 'sinigang_chicken',
    snack: 'sinigang_chicken',
  }
  const wish = {
    budget: null,
    adults: 2,
    kids: 0,
    origin: 'any',
    locale: 'en',
    // As long as the longest name a dish has today, two hundred times.
    avoid: Array.from({ length: 200 }, (_, i) => `dish_sinigang_long_${i}`),
    allergies: ['milk', 'egg', 'peanut', 'nut', 'fish', 'shrimp', 'soy', 'wheat', 'coconut'],
    like: [],
    balance: true,
    home: ['salt', 'pepper', 'msg'],
    prices: {},
    meat: 'chicken',
    days: Array(7).fill(day),
    fill: [],
  }
  assert.ok(JSON.stringify(wish).length < 8192)
  assert.equal((await post('/v1/plans/week', wish, { cookie })).status, 200)
  // Past the limit it is refused as too large, and never read in part.
  const prices = Object.fromEntries(
    Array.from({ length: 200 }, (_, i) => [`a_food_with_a_name_${i}`, 10_000]),
  )
  assert.equal((await post('/v1/plans/week', { ...wish, prices }, { cookie })).status, 413)
})
