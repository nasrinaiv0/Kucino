import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { mealAt, Planner } from '../../apps/api/plans.ts'
import { StoreError } from '../../apps/api/store.ts'
import { enough, halves } from '../../packages/calculation/plan.ts'
import type { Basket, PlanRequest } from '../../packages/contracts/plan.ts'
import { type Nameable, readRequest } from '../../packages/domain/ask.ts'

const planner = new Planner(readCandidates)
const base: PlanRequest = {
  budget: { amount_minor: 50_000, currency: 'PHP' },
  adults: 2,
  kids: 1,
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
const plan = (over: Partial<PlanRequest> = {}) => planner.plan({ ...base, ...over })
const budget = (amount_minor: number) => ({ budget: { amount_minor, currency: 'PHP' as const } })
/** The sums a basket must keep, whatever the prices are that day. */
function sound({ groceries, total_minor, used_minor, unpriced, left_minor, fits }: Basket, limit: number) {
  assert.equal(
    total_minor,
    groceries.reduce((sum, line) => sum + (line.cost_minor ?? 0), 0),
  )
  assert.equal(unpriced, groceries.filter((line) => line.cost_minor === null).length)
  assert.equal(left_minor, limit - total_minor)
  assert.equal(fits, total_minor > limit ? 'over' : unpriced ? 'unsure' : 'fits')
  assert.ok(used_minor <= total_minor + groceries.filter((line) => line.home).length * 1e7)
  for (const line of groceries) {
    assert.ok(Number.isInteger(line.cost_minor ?? 0))
    // No price means no cost and no source: nothing is filled in.
    assert.equal(line.price === null, line.source === null)
    if (!line.home && line.buy) assert.equal(line.cost_minor === null, line.price === null)
  }
}

test('every total is the sum of its lines, in whole centavos', async () => {
  const found = await plan()
  assert.ok(found.dishes.length > 0 && found.dishes.length <= 5)
  for (const dish of found.dishes) sound(dish, 50_000)
})
test('a budget that matches the shop to the centavo fits, and one centavo less does not', async () => {
  const [dish] = (await plan({ home: [] })).dishes.filter((one) => one.unpriced === 0)
  assert.ok(dish)
  const same = (found: Awaited<ReturnType<typeof plan>>) =>
    found.dishes.find((one) => one.recipeId === dish.recipeId)
  assert.equal(same(await plan({ home: [], ...budget(dish.total_minor) }))?.fits, 'fits')
  assert.equal(same(await plan({ home: [], ...budget(dish.total_minor - 1) }))?.fits, 'over')
})
test('a price nobody published stays empty until the cook types one', async () => {
  const before = (await plan({ home: [] })).dishes.find((one) => one.recipeId === 'adobo')
  const bay = before?.groceries.find((line) => line.ingredientId === 'bay')
  assert.deepEqual([bay?.cost_minor, bay?.price, bay?.source, before?.fits], [null, null, null, 'unsure'])
  const after = (await plan({ home: [], prices: { bay: 1500, pepper: 2000 } })).dishes.find(
    (one) => one.recipeId === 'adobo',
  )
  const typed = after?.groceries.find((line) => line.ingredientId === 'bay')
  assert.deepEqual([typed?.cost_minor, typed?.source, after?.unpriced], [1500, 'own', 0])
  assert.equal(after?.total_minor, (before?.total_minor ?? 0) + 1500 + 2000)
})
test('what is already at home costs nothing, and shops sell whole packs', async () => {
  const [bought] = (await plan({ home: [] })).dishes.filter((one) => one.recipeId === 'tinola')
  const [owned] = (await plan({ home: ['chicken'] })).dishes.filter((one) => one.recipeId === 'tinola')
  const chicken = bought?.groceries.find((line) => line.ingredientId === 'chicken')
  assert.equal((bought?.total_minor ?? 0) - (owned?.total_minor ?? 0), chicken?.cost_minor)
  assert.equal(owned?.groceries.find((line) => line.ingredientId === 'chicken')?.home, true)
  // A spoonful of fish sauce still means a whole bottle at the till, but not on the plate.
  assert.ok((bought?.used_minor ?? 0) < (bought?.total_minor ?? 0))
  for (const line of bought?.groceries ?? []) if (line.buy) assert.ok(Number.isInteger(line.buy.count))
})
test('a child counts as half an adult, and more people never cook less', async () => {
  assert.equal(halves({ adults: 2, kids: 1 }), 5)
  assert.equal((await plan()).eaters, 2.5)
  const small = (await plan({ adults: 1, kids: 0 })).dishes.find((one) => one.recipeId === 'tinola')
  const large = (await plan({ adults: 6, kids: 4 })).dishes.find((one) => one.recipeId === 'tinola')
  assert.ok(small && large && large.makes >= 8 && small.makes >= 1)
  assert.ok(large.total_minor > small.total_minor)
  const tinola = readCandidates().find(({ id }) => id === 'tinola')
  assert.ok(tinola)
  // Nothing in the app can cook for a crowd the recipe page cannot scale to.
  assert.equal(enough({ recipe: tinola, serving: { meals: ['dinner'], feeds: 1 } }, 40), null)
})
test('one shopping list for the day pays for a shared bottle once', async () => {
  const found = await plan({ ...budget(200_000), menu: { lunch: 'adobo', dinner: 'tinola' } })
  assert.ok(found.menu)
  sound(found.menu, 200_000)
  assert.deepEqual(
    found.menu.courses.map(({ meal, recipeId }) => [meal, recipeId]),
    [
      ['lunch', 'adobo'],
      ['dinner', 'tinola'],
    ],
  )
  const alone = (id: string) => found.dishes.find((one) => one.recipeId === id)?.total_minor ?? Number.NaN
  assert.ok(found.menu.total_minor < alone('adobo') + alone('tinola'))
  assert.equal(found.menu.groceries.filter((line) => line.ingredientId === 'oil').length, 1)
})
test('dishes with something to avoid never appear, alone or on the menu', async () => {
  const found = await plan({ avoid: ['pork', 'peanuts'], menu: { lunch: 'kare' }, ...budget(500_000) })
  const ids = found.dishes.map((one) => one.recipeId)
  assert.ok(!ids.includes('sinigang') && !ids.includes('kare'))
  assert.ok(ids.includes('sinigang_beef'))
  assert.equal(found.menu, null)
})
test('the meat a person cooks with decides which version of a dish is offered', async () => {
  const ids = (await plan({ meat: 'lamb', ...budget(500_000) })).dishes.map((one) => one.recipeId)
  assert.ok(ids.includes('sinigang_lamb') && !ids.includes('sinigang'))
})
test('auto picks the meal by the clock and the country only where dishes exist', async () => {
  assert.deepEqual([6, 11, 15, 22].map(mealAt), ['breakfast', 'lunch', 'dinner', 'breakfast'])
  const there = await plan({ meal: 'auto', origin: 'auto', hour: 12, place: 'IT' })
  assert.deepEqual(
    [there.meal, there.origin, there.dishes.map((one) => one.recipeId)],
    ['lunch', 'IT', ['aglio']],
  )
  assert.equal((await plan({ origin: 'auto', place: 'JP' })).origin, 'any')
})
test('a request outside the limits is refused', async () => {
  const refused = (body: unknown) =>
    assert.rejects(planner.plan(body), (error) => error instanceof StoreError && error.status === 400)
  await refused({ ...base, ...budget(-5) })
  await refused({ ...base, ...budget(10.5) })
  await refused({ ...base, adults: 0, kids: 0 })
  await refused({ ...base, adults: 99 })
  await refused({ ...base, budget: { amount_minor: 5000, currency: 'USD' } })
  await refused({ ...base, text: 'x'.repeat(301) })
  await refused({ ...base, role: 'admin' })
  await refused({ ...base, prices: { chicken: -1 } })
})
test('every price names where and when it was published, and every dish can be costed', () => {
  const { sources, items, free } = planner.prices
  for (const { url, date } of Object.values(sources)) {
    assert.match(url, /^https:\/\//)
    assert.ok(Date.parse(date) <= Date.now())
  }
  const meals: Record<string, unknown> = JSON.parse(readFileSync('content/meals.json', 'utf8'))
  for (const recipe of readCandidates().filter(({ id }) => meals[id]))
    for (const line of recipe.ingredients)
      assert.ok(items[line.ingredientId] || free.includes(line.ingredientId), line.ingredientId)
})

const pantry: Nameable[] = [
  { ids: ['pork'], names: ['pork', 'Pork belly', 'Liyempo'] },
  { ids: ['peanuts', 'dish_kare'], names: ['Peanuts', 'Mani', 'Arachidi'] },
  { ids: ['rice'], names: ['rice', 'Steamed rice', 'Kanin'] },
  { ids: ['bihon'], names: ['bihon', 'Rice noodles'] },
  { ids: ['dish_sinigang'], names: ['pork', 'baboy', 'maiale'] },
]
const read = (text: string) => readRequest(text, pantry)
test('a typed request is read in English, Filipino and Italian', () => {
  assert.deepEqual(read('1,500 pesos for 4 adults and 2 kids, lunch, no pork'), {
    budget: 150_000,
    adults: 4,
    kids: 2,
    meal: 'lunch',
    avoid: [{ word: 'pork', ids: ['pork', 'dish_sinigang'] }],
  })
  assert.deepEqual(read('badyet 800, 3 matanda at dalawang bata, hapunan, walang baboy'), {
    budget: 80_000,
    adults: 3,
    kids: 2,
    meal: 'dinner',
    avoid: [{ word: 'baboy', ids: ['dish_sinigang'] }],
  })
  assert.deepEqual(read('spesa 2k per 4 persone, pranzo, senza maiale'), {
    budget: 200_000,
    adults: 4,
    kids: 0,
    meal: 'lunch',
    avoid: [{ word: 'maiale', ids: ['dish_sinigang'] }],
  })
  assert.deepEqual(read('1.5k, whole day, italian'), { budget: 150_000, day: true, origin: 'IT' })
  assert.deepEqual(read('₱350.50'), { budget: 35_050 })
  assert.deepEqual(read('for 2'), { adults: 2, kids: 0 })
  assert.deepEqual(read('something cheaper'), { cheaper: true })
  assert.deepEqual(read('next'), { next: true })
  assert.deepEqual(read('hello'), {})
})
test('having rice is not having rice noodles', () => {
  assert.deepEqual(read('I have rice').home, [{ word: 'rice', ids: ['rice'] }])
  // Money and people after "I have" are not food.
  assert.equal(read('I have 500 pesos and two kids').home, undefined)
})
test('an allergy is never passed over, and a certified diet is never claimed', async () => {
  assert.deepEqual(read('allergic to peanuts'), {
    allergy: true,
    avoid: [{ word: 'peanuts', ids: ['peanuts', 'dish_kare'] }],
  })
  assert.deepEqual(read('I have an allergy'), { allergy: true, unknown: [''] })
  assert.deepEqual(read('no cilantro'), { unknown: ['cilantro'] })
  // A list of foods stops at the next wish, which is never taken for a food nobody knows.
  assert.deepEqual(read('allergic to peanuts, halal, 900 for dinner').unknown, undefined)
  assert.deepEqual(read('no pork, dinner, italian').unknown, undefined)
  const halal = read('halal dinner')
  assert.deepEqual([halal.uncertified, halal.avoid?.[0]?.word], [true, 'pork'])
  const vague = await plan({ text: 'my son has an allergy' })
  assert.deepEqual([vague.unclear, vague.dishes, vague.menu], [true, [], null])
  const named = await plan({ text: 'allergic to peanuts', ...budget(500_000) })
  assert.equal(named.unclear, false)
  assert.ok(!named.dishes.some((one) => one.recipeId === 'kare'))
})
test('a message changes only what it mentions, inside the planner limits', async () => {
  const found = await plan({ text: 'make it 999999 for 40 people, whole day' })
  assert.equal(found.request.budget?.amount_minor, 10_000_000)
  assert.deepEqual([found.request.adults, found.request.kids], [12, 0])
  assert.equal(found.request.meal, 'dinner')
  assert.ok(found.menu && found.menu.courses.length >= 2)
  assert.deepEqual(Object.keys(found.request.menu).sort(), found.menu.courses.map(({ meal }) => meal).sort())
  assert.equal((await plan({ text: 'cheaper please' })).request.sort, 'cheapest')
  assert.equal(found.reader, 'rules')
})
test('a first message may bring the budget, and without one nothing is suggested', async () => {
  const waiting = await plan({ budget: null })
  assert.deepEqual([waiting.request.budget, waiting.dishes, waiting.menu], [null, [], null])
  const named = await plan({ budget: null, text: '800 for 4, lunch' })
  assert.deepEqual(named.request.budget, { amount_minor: 80_000, currency: 'PHP' })
  assert.ok(named.dishes.length > 0)
  // The size a price is quoted for travels with every line, priced or not.
  for (const line of named.dishes.flatMap((dish) => dish.groceries))
    if (line.buy)
      assert.ok(line.buy.per >= line.buy.size && (line.price?.size ?? line.buy.per) === line.buy.per)
})
