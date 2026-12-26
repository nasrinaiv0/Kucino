import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { mealAt, Planner } from '../../apps/api/plans.ts'
import { StoreError } from '../../apps/api/store.ts'
import { enough, halves } from '../../packages/calculation/plan.ts'
import { type Basket, DAILY, MEALS, type Plan, type PlanRequest } from '../../packages/contracts/plan.ts'
import { readRequest } from '../../packages/domain/ask.ts'
import type { Nameable } from '../../packages/domain/words.ts'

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
  allergies: [],
  like: [],
  balance: false,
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
test('a snack is a meal of its own, and no part of the day Kucino puts together', async () => {
  assert.deepEqual(
    [DAILY, MEALS],
    [
      ['breakfast', 'lunch', 'dinner'],
      ['breakfast', 'lunch', 'dinner', 'snack'],
    ],
  )
  const found = await plan({ meal: 'snack', ...budget(150_000) })
  assert.equal(found.meal, 'snack')
  assert.deepEqual(found.dishes.map((one) => one.recipeId).sort(), ['gelato', 'halo', 'pears'])
  for (const dish of found.dishes) sound(dish, 150_000)
  // The rest of the day and "whole day" are still the three meals.
  for (const dish of [...found.dishes, ...(await plan(budget(150_000))).dishes])
    assert.deepEqual(
      dish.day.map(({ meal }) => meal),
      [...DAILY],
    )
  for (const meal of ['snack', 'dinner'] as const) {
    const whole = await plan({ meal, text: 'whole day', ...budget(150_000) })
    assert.deepEqual(Object.keys(whole.request.menu), [...DAILY])
  }
  // One somebody chose stands on the menu and in its one shop.
  const { menu } = await plan({ ...budget(200_000), menu: { snack: 'halo', dinner: 'tinola' } })
  assert.deepEqual(
    menu?.courses.map(({ meal, recipeId }) => [meal, recipeId]),
    [
      ['dinner', 'tinola'],
      ['snack', 'halo'],
    ],
  )
  // No hour of the day is snack time by itself.
  for (let hour = 0; hour < 24; hour++) assert.ok(DAILY.some((meal) => meal === mealAt(hour)))
})
test('a country counts as near only where it has a dish for the meal asked for', async () => {
  // Pears are the only British dish, and they are no lunch.
  const lunch = await plan({ origin: 'auto', place: 'GB', meal: 'lunch' })
  assert.equal(lunch.origin, 'any')
  assert.ok(lunch.dishes.length > 1)
  const snack = await plan({ origin: 'auto', place: 'GB', meal: 'snack' })
  assert.deepEqual([snack.origin, snack.dishes.map((one) => one.recipeId)], ['GB', ['pears']])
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
  // Anything in the collection may be put on a week, so none may be without its meals or a price.
  assert.deepEqual(
    Object.keys(meals).sort(),
    readCandidates()
      .map(({ id }) => id)
      .sort(),
  )
  for (const recipe of readCandidates())
    for (const line of recipe.ingredients)
      assert.ok(items[line.ingredientId] || free.includes(line.ingredientId), line.ingredientId)
})

const pantry: Nameable[] = [
  { ids: ['pork'], names: ['pork', 'Pork belly', 'Liyempo'] },
  { ids: ['peanuts', 'dish_kare'], names: ['Peanuts', 'Mani', 'Arachidi'] },
  { ids: ['rice'], names: ['rice', 'Steamed rice', 'Kanin', 'Riso al vapore'] },
  { ids: ['bihon'], names: ['bihon', 'Rice noodles', 'Spaghettini di riso (bihon)'] },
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
test('a snack is read by the names people give it, unless they want none', () => {
  for (const text of ['merienda', 'meryenda', 'snack', 'snacks', 'spuntino', 'merenda'])
    assert.deepEqual(read(text), { meal: 'snack' }, text)
  assert.deepEqual(read('merienda para sa 4'), { meal: 'snack', adults: 4, kids: 0 })
  // A meal named beside it is the one a single answer is about.
  assert.equal(read('dinner and a snack').meal, 'dinner')
  for (const text of ['no snacks', 'walang meryenda', 'senza spuntini'])
    assert.deepEqual(read(text), {}, text)
})
test('a whole week is read in three languages, and its days are not people', () => {
  for (const text of [
    'plan my whole week',
    '7 days',
    'buong linggo',
    'tutta la settimana',
    'for 7 days',
    'a week',
    'para sa isang linggo',
    'pitong araw',
    'per una settimana',
    'sette giorni',
    'weekly menu',
    '7-day plan',
    'a menu for one-week',
  ])
    assert.deepEqual(read(text), { week: true }, text)
  assert.deepEqual(read('plan my week for 3000'), { week: true, budget: 300_000 })
  assert.deepEqual(read('this week, 3,000 pesos for 2 adults and 1 kid, no pork'), {
    week: true,
    budget: 300_000,
    adults: 2,
    kids: 1,
    avoid: [{ word: 'pork', ids: ['pork', 'dish_sinigang'] }],
  })
  assert.deepEqual(read('budget 7 days 3000, for 4'), { week: true, budget: 300_000, adults: 4, kids: 0 })
  assert.deepEqual(read('for a week for 4'), { week: true, adults: 4, kids: 0 })
  assert.deepEqual(read('no pork all week'), {
    week: true,
    avoid: [{ word: 'pork', ids: ['pork', 'dish_sinigang'] }],
  })
  // The week to come is a week, not another dish.
  for (const text of ['next week', 'the next 7 days', 'susunod na linggo', 'la prossima settimana'])
    assert.deepEqual(read(text), { week: true }, text)
  assert.deepEqual(read('next'), { next: true })
  // Sunday, a weekend, weeks gone by and how often are not a week to plan.
  for (const text of [
    'sa linggo',
    'weekend',
    'nel fine settimana',
    'last week',
    'the last 7 days',
    'la settimana scorsa',
    'once a week',
    'a week ago',
  ])
    assert.equal(read(text).week, undefined, text)
  // Other lengths of time are not people either, and Kucino plans no other than a week.
  for (const text of ['for 2 weeks', 'for 3 days', 'para sa 3 araw', 'per 10 giorni'])
    assert.deepEqual(read(text), {}, text)
})
test('having rice is not having rice noodles', () => {
  assert.deepEqual(read('I have rice').home, [{ word: 'rice', ids: ['rice'] }])
  // Money and people after "I have" are not food.
  assert.equal(read('I have 500 pesos and two kids').home, undefined)
  // The little words inside a name are not asked of the cook: "riso al vapore" is the whole name.
  assert.deepEqual(read('ho riso al vapore').home, [{ word: 'riso al vapore', ids: ['rice'] }])
  // A word that is only part of a name names nothing, so nothing is taken to be at home by a guess.
  assert.equal(read('ho riso').home, undefined)
})
test('an allergy is never passed over, and a certified diet is never claimed', async () => {
  assert.deepEqual(read('allergic to peanuts'), { allergy: true, allergens: ['peanut'] })
  // An allergy to a food that is no usual allergen still leaves that food out.
  assert.deepEqual(read('allergic to rice'), {
    allergy: true,
    avoid: [{ word: 'rice', ids: ['rice', 'bihon'] }],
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

const ids = (found: Plan) => found.dishes.map((one) => one.recipeId)
const kinds = (found: Plan) => found.suggestions.map((step) => step.kind)
const atHome = ['salt', 'pepper', 'msg', 'chicken', 'rice', 'garlic']
test('what is at home ranks the dishes, and each says how much of it is there', async () => {
  const found = await plan({ text: 'I have chicken, rice and garlic' })
  assert.equal(found.request.sort, 'home')
  assert.deepEqual(ids(found).slice(0, 3), ['adobo', 'aglio', 'tinola'])
  for (const dish of found.dishes) {
    sound(dish, 50_000)
    // The server counts what is there, so the screen has nothing to add up.
    const bought = dish.groceries.filter((line) => line.buy)
    assert.deepEqual(dish.stocked, { have: bought.filter((line) => line.home).length, of: bought.length })
  }
  // Among dishes the budget covers, none has a smaller share at home than the one after it.
  const within = found.dishes.filter((dish) => dish.fits !== 'over')
  for (const [at, dish] of within.entries()) {
    const next = within[at + 1]
    if (next) assert.ok(dish.stocked.have * next.stocked.of >= next.stocked.have * dish.stocked.of)
  }
  assert.deepEqual(found.dishes[0]?.stocked, { have: 4, of: 8 })
  // A dish that is nearly all at home still comes after every dish the budget covers.
  const tight = await plan({ ...budget(20_000), home: atHome, sort: 'home' })
  const fits = tight.dishes.map((dish) => dish.fits !== 'over')
  assert.deepEqual(
    fits,
    [...fits].sort((a, b) => Number(b) - Number(a)),
  )
})
test('asking to use what is at home changes nothing until Kucino knows what that is', async () => {
  const empty = await plan({ text: 'use what I have' })
  assert.deepEqual([empty.understood, empty.request.sort], [{ stock: true }, 'value'])
  const known = await plan({ home: atHome, text: 'gamitin kung ano ang meron' })
  assert.deepEqual([known.understood, known.request.sort], [{ stock: true }, 'home'])
  assert.equal(readRequest('usa quello che abbiamo', pantry).stock, true)
})
test('one more person is one more, never a new head count', async () => {
  assert.deepEqual(read('for one more person'), { more: 'adult' })
  assert.deepEqual(read('isa pang bata'), { more: 'child' })
  assert.deepEqual(read("un'altra persona"), { more: 'adult' })
  // "Another" by itself still asks for another dish.
  assert.deepEqual(read('another one'), { next: true })
  const grown = await plan({ text: 'one more adult' })
  assert.deepEqual([grown.request.adults, grown.request.kids, grown.eaters], [3, 1, 3.5])
  const small = await plan({ text: 'another kid' })
  assert.deepEqual([small.request.adults, small.request.kids], [2, 2])
  const full = await plan({ adults: 12, kids: 0, text: 'one more person' })
  assert.deepEqual([full.request.adults, full.request.kids], [12, 0])
})
test('a menu for the day says what one shop saves, from its own totals', async () => {
  const wide = { ...budget(150_000), adults: 5, kids: 0 }
  const { menu } = await plan({ ...wide, text: 'whole day' })
  assert.ok(menu && menu.courses.length === 3)
  sound(menu, 150_000)
  // Each dish shopped for by itself, as the same server costs it.
  let apart = 0
  for (const { meal, recipeId } of menu.courses) {
    const alone = (await plan({ ...wide, meal, menu: { [meal]: recipeId } })).menu
    assert.ok(alone)
    apart += alone.total_minor
  }
  assert.equal(menu.apart_minor, apart)
  assert.equal(menu.saved_minor, apart - menu.total_minor)
  assert.ok(menu.saved_minor > 0 && menu.shared.length > 0)
  for (const name of menu.shared) assert.ok(name.en && name.fil && name.it)
  const one = (await plan({ menu: { dinner: 'tinola' } })).menu
  assert.deepEqual([one?.saved_minor, one?.apart_minor, one?.shared], [0, one?.total_minor, []])
})
test('a next step is offered only where it would change the plan', async () => {
  const first = await plan()
  assert.ok(first.suggestions.length > 0 && first.suggestions.length <= 4)
  // Cheapest first is the order already, the budget fits, and nothing beyond the usual is at home.
  assert.deepEqual(ids(await plan({ sort: 'cheapest' })), ids(first))
  for (const kind of ['cheaper', 'home', 'value', 'budget', 'day'] as const)
    assert.ok(!kinds(first).includes(kind), kind)
  // Every step offered, sent back as it is, gives another plan.
  for (const step of first.suggestions) {
    const next = await plan(step.change)
    assert.notDeepEqual([next.dishes, next.menu, next.eaters], [first.dishes, first.menu, first.eaters])
  }
  const more = first.suggestions.find((step) => step.kind === 'more')
  assert.deepEqual(more?.change, { adults: 3 })
  assert.ok(!kinds(await plan({ adults: 12, kids: 0, ...budget(500_000) })).includes('more'))
  const without = first.suggestions.find((step) => step.kind === 'without')
  assert.ok(without?.kind === 'without' && without.food === 'chicken')
  const left = await plan(without.change)
  assert.ok(
    left.dishes.length > 0 && !left.dishes.some((dish) => dish.recipeId === first.dishes[0]?.recipeId),
  )
  assert.deepEqual(ids(left), ids(await plan({ text: 'no chicken' })))
  // Nothing is suggested while an allergy is unplaced or no budget is named.
  assert.deepEqual((await plan({ text: 'I have an allergy' })).suggestions, [])
  assert.deepEqual((await plan({ budget: null })).suggestions, [])
})
test('a budget too small offers the smallest one that reaches a dish', async () => {
  const short = await plan({ ...budget(20_000), adults: 4, kids: 0 })
  assert.ok(short.dishes.every((dish) => dish.fits === 'over'))
  // While nothing fits, the budget is the only step worth offering: no other would bring a dish.
  assert.deepEqual(kinds(short), ['budget'])
  const [step] = short.suggestions
  assert.ok(step?.kind === 'budget')
  const cheapest = Math.min(...short.dishes.map((dish) => dish.total_minor))
  const raised = step.change.budget.amount_minor
  // Whole tens of pesos, and no more of them than the cheapest dish needs.
  assert.ok(raised % 1000 === 0 && raised >= cheapest && raised - cheapest < 1000)
  const after = await plan({ adults: 4, kids: 0, ...step.change })
  assert.notEqual(after.dishes[0]?.fits, 'over')
  assert.ok(!kinds(after).includes('budget'))
})
test('a day that outgrows the budget offers the budget that covers it, and nothing else', async () => {
  const two = { ...budget(90_000), adults: 2, kids: 0 }
  const day = (await plan(two)).suggestions.find((step) => step.kind === 'day')
  assert.ok(day?.kind === 'day')
  // One more at the table, and the same three meals no longer fit.
  const three = await plan({ ...two, adults: 3, ...day.change })
  assert.ok(three.menu?.fits === 'over' && three.dishes[0]?.fits !== 'over')
  assert.deepEqual(kinds(three), ['budget'])
  const [step] = three.suggestions
  assert.ok(step?.kind === 'budget')
  const raised = step.change.budget.amount_minor
  assert.ok(raised % 1000 === 0 && raised >= three.menu.total_minor && raised - three.menu.total_minor < 1000)
  const after = await plan({ ...two, adults: 3, ...day.change, ...step.change })
  assert.notEqual(after.menu?.fits, 'over')
  assert.deepEqual(after.menu?.total_minor, three.menu.total_minor)
})
test('a food the cook says is at home is never the one Kucino offers to leave out', async () => {
  const usual = await plan()
  const left = usual.suggestions.find((step) => step.kind === 'without')
  assert.ok(left?.kind === 'without' && left.food === 'chicken')
  assert.ok(!kinds(await plan({ home: atHome })).includes('without'))
  assert.ok(!kinds(await plan({ text: 'I have chicken, rice and garlic' })).includes('without'))
})
test('the whole day and another order are offered as the same change a typed line makes', async () => {
  const wide = { ...budget(150_000), adults: 5, kids: 0 }
  const day = (await plan(wide)).suggestions.find((step) => step.kind === 'day')
  assert.ok(day?.kind === 'day')
  const typed = await plan({ ...wide, text: 'whole day' })
  assert.deepEqual(day.change.menu, typed.request.menu)
  assert.deepEqual((await plan({ ...wide, ...day.change })).menu, typed.menu)
  assert.ok(!kinds(typed).includes('day'))
  // With things at home the orders differ, so another order is offered, and never the same one twice.
  const value = await plan({ home: atHome })
  const home = await plan({ home: atHome, sort: 'home' })
  assert.notDeepEqual(ids(value), ids(home))
  assert.ok(kinds(value).includes('home') && !kinds(value).includes('value'))
  assert.ok(!kinds(home).includes('home'))
  const orders = [ids(home).join()]
  for (const step of home.suggestions)
    if (step.kind === 'cheaper' || step.kind === 'value')
      orders.push(ids(await plan({ home: atHome, ...step.change })).join())
  assert.ok(orders.length > 1 && new Set(orders).size === orders.length)
  assert.ok(orders.includes(ids(value).join()))
})
