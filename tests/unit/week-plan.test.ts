import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { Facts } from '../../apps/api/facts.ts'
import { Planner } from '../../apps/api/plans.ts'
import { StoreError } from '../../apps/api/store.ts'
import { type Collection, weekFor } from '../../apps/api/week.ts'
import { ALLERGENS } from '../../packages/contracts/nutrition.ts'
import {
  DAILY,
  type DayMenu,
  MEALS,
  type Meal,
  WEEK,
  type Week,
  type WeekRequest,
} from '../../packages/contracts/plan.ts'

const recipes = readCandidates()
const planner = new Planner(readCandidates)
const facts = new Facts()
const empty = (): DayMenu[] => Array.from({ length: WEEK }, () => ({}))
const base: WeekRequest = {
  budget: null,
  adults: 2,
  kids: 1,
  origin: 'auto',
  locale: 'en',
  avoid: [],
  allergies: [],
  like: [],
  balance: false,
  prices: {},
  meat: null,
  days: empty(),
  fill: [...DAILY],
}
const week = (over: Partial<WeekRequest> = {}) => planner.week({ ...base, ...over })
const pesos = (amount_minor: number) => ({ budget: { amount_minor, currency: 'PHP' as const } })
/** What this person pays for everything nobody published a price for, so a total is the whole of it. */
const known = Object.fromEntries(
  Object.entries(planner.prices.items).flatMap(([id, item]) =>
    item.price_minor === null ? [[id, 5000]] : [],
  ),
)
const shelves: Record<string, { of?: string }> = JSON.parse(readFileSync('content/shelves.json', 'utf8'))
/** Versions of one dish, such as sinigang with beef, are one dish to whoever eats it. */
const family = (id: string) => shelves[id]?.of ?? id
/** Every dish of the week, meal by meal in the order the days are eaten. */
const eaten = ({ days }: Week) =>
  days.flatMap((day, at) =>
    MEALS.flatMap((meal) => {
      const serving = day[meal]
      return serving ? [{ day: at, meal, id: serving.recipeId, family: family(serving.recipeId) }] : []
    }),
  )
const menus = ({ days }: Week): DayMenu[] =>
  days.map((day) => Object.fromEntries(Object.entries(day).map(([meal, { recipeId }]) => [meal, recipeId])))
const total = ({ shop }: Week) => shop?.total_minor ?? Number.NaN
/** The sums one shop must keep, whatever the prices are that day. */
function sound({ shop }: Week, limit: number | null) {
  assert.ok(shop)
  assert.equal(
    shop.total_minor,
    shop.groceries.reduce((sum, line) => sum + (line.cost_minor ?? 0), 0),
  )
  assert.equal(shop.unpriced, shop.groceries.filter((line) => line.cost_minor === null).length)
  assert.equal(new Set(shop.groceries.map((line) => line.ingredientId)).size, shop.groceries.length)
  if (limit === null) return assert.deepEqual([shop.left_minor, shop.fits], [null, null])
  assert.equal(shop.left_minor, limit - shop.total_minor)
  assert.equal(shop.fits, shop.total_minor > limit ? 'over' : shop.unpriced ? 'unsure' : 'fits')
}

test('seven open days become 21 meals, no dish twice in a day and all of them before a third time', () => {
  const found = week()
  assert.deepEqual([found.days.length, found.open, found.unsuited, found.raise], [WEEK, 0, [], null])
  sound(found, null)
  const meals = eaten(found)
  assert.equal(meals.length, WEEK * DAILY.length)
  for (const day of found.days) {
    assert.deepEqual(Object.keys(day), [...DAILY])
    assert.equal(new Set(Object.values(day).map(({ recipeId }) => family(recipeId))).size, DAILY.length)
  }
  const suits: Record<string, { meals: Meal[] }> = JSON.parse(readFileSync('content/meals.json', 'utf8'))
  for (const { id, meal } of meals) assert.ok(suits[id]?.meals.includes(meal), `${id} for ${meal}`)
  const dinners = new Set(
    Object.entries(suits).flatMap(([id, one]) => (one.meals.includes('dinner') ? [family(id)] : [])),
  )
  const times = new Map<string, number>()
  for (const one of meals) {
    const count = (times.get(one.family) ?? 0) + 1
    if (count === 3)
      assert.deepEqual(
        [...dinners].filter((id) => !times.has(id)),
        [],
      )
    times.set(one.family, count)
  }
  assert.equal(times.size, dinners.size)
})
test('the same request gives the same week', () => {
  const asked = { ...pesos(300_000), like: ['beef'], balance: true, fill: [...MEALS] }
  assert.deepEqual(week(asked), week(asked))
})
test('the fixed order of rules: least used, then longest since, looking both ways', () => {
  // One meal a day. Six dishes come before the first of them comes again.
  const alone = eaten(week({ fill: ['dinner'] })).map((one) => one.family)
  assert.equal(new Set(alone.slice(0, 6)).size, 6)
  assert.equal(alone[6], alone[0])
  // Tinola at both ends of the week is two already, so nothing near either end repeats it.
  const days = empty()
  days[0] = { dinner: 'tinola' }
  days[6] = { dinner: 'tinola' }
  const between = eaten(week({ fill: ['dinner'], days })).slice(1, 6)
  assert.equal(new Set(between.map((one) => one.family)).size, 5)
  assert.ok(!between.some((one) => one.family === 'tinola'))
  // Three snacks for seven days: none on two days in a row, and none far more often than another.
  const snacks = eaten(week({ fill: ['snack'] })).map(({ id }) => id)
  assert.deepEqual([...new Set(snacks)].sort(), ['gelato', 'halo', 'pears'])
  for (const [at, id] of snacks.entries()) assert.notEqual(id, snacks[at + 1])
})
test('what is chosen comes back as it was, is counted, and may be any dish for any meal', () => {
  const days = empty()
  days[1] = { breakfast: 'halo', dinner: 'sinigang_beef' }
  days[4] = { lunch: 'kare', snack: 'adobo' }
  const only = week({ days, fill: [] })
  assert.deepEqual([menus(only), only.open, only.unsuited], [days, 0, []])
  assert.deepEqual(only.request.days, days)
  sound(only, null)
  const full = week({ days })
  assert.deepEqual(menus(full)[1]?.breakfast, 'halo')
  assert.deepEqual(menus(full)[1]?.dinner, 'sinigang_beef')
  assert.deepEqual([menus(full)[4]?.lunch, menus(full)[4]?.snack], ['kare', 'adobo'])
  // Another version of a chosen dish is still the same dish that day.
  assert.notEqual(family(menus(full)[1]?.lunch ?? ''), 'sinigang')
  // Two dishes chosen for one day stay, even where Kucino would not have put them together.
  const twice = week({ days: [{ lunch: 'adobo', dinner: 'adobo' }], fill: [] })
  assert.deepEqual(menus(twice), [{ lunch: 'adobo', dinner: 'adobo' }])
  assert.equal(twice.shop?.groceries.find((line) => line.ingredientId === 'chicken')?.needs.length, 2)
})
test('one shop for the week is never dearer than seven', () => {
  const found = week({ fill: [...MEALS], prices: known })
  sound(found, null)
  const apart = menus(found).map((day) => week({ days: [day], fill: [], prices: known }))
  for (const day of apart) sound(day, null)
  assert.ok(total(found) <= apart.reduce((sum, day) => sum + total(day), 0))
  assert.equal(found.eaters, 2.5)
})
test('a week over its budget is made cheaper, to the centavo', () => {
  const free = week({ prices: known })
  const cheap = week({ prices: known, ...pesos(2000) })
  assert.equal(cheap.shop?.fits, 'over')
  assert.ok(total(cheap) < total(free))
  const reached = week({ prices: known, ...pesos(total(cheap)) })
  sound(reached, total(cheap))
  assert.deepEqual([reached.shop?.fits, reached.raise], ['fits', null])
  const short = week({ prices: known, ...pesos(total(cheap) - 1) })
  sound(short, total(cheap) - 1)
  assert.equal(short.shop?.fits, 'over')
  // Cheap or not, no dish comes twice in a day.
  for (const day of cheap.days)
    assert.equal(new Set(Object.values(day).map(({ recipeId }) => family(recipeId))).size, DAILY.length)
  // A budget that leaves room changes nothing about what is cooked.
  assert.deepEqual(menus(week({ prices: known, ...pesos(1_000_000) })), menus(free))
})
test('variety steps down with the budget, a dish at a time, and never the other way', () => {
  const asked = { adults: 2, kids: 0 }
  const dishes = (found: Week) => {
    const times = new Map<string, number>()
    for (const one of eaten(found)) times.set(one.family, (times.get(one.family) ?? 0) + 1)
    return times
  }
  const free = week(asked)
  const least = week({ ...asked, ...pesos(2000) }).raise?.amount_minor ?? Number.NaN
  assert.ok(least < total(free))
  let before = 0
  for (let amount = least; amount < total(free) + 10_000; amount += 10_000) {
    const found = week({ ...asked, ...pesos(amount) })
    sound(found, amount)
    assert.notEqual(found.shop?.fits, 'over', `${amount}`)
    assert.deepEqual([found.open, found.raise], [0, null])
    for (const day of found.days)
      assert.equal(new Set(Object.values(day).map(({ recipeId }) => family(recipeId))).size, DAILY.length)
    // More to spend never means fewer different dishes, and one more at a time is the steepest step.
    const { size } = dishes(found)
    assert.ok(size >= before && (!before || size <= before + 1), `${before} then ${size} at ${amount}`)
    before = size
  }
  assert.equal(before, dishes(free).size)
  const [little, more] = [244_000, 450_000].map((amount) => dishes(week({ ...asked, ...pesos(amount) })))
  assert.ok(little && more && more.size >= little.size + 2)
  assert.ok(Math.max(...more.values()) < Math.max(...little.values()))
})
test('what is chosen or left out stays so on the way down', () => {
  const days = empty().map(
    (_, at): DayMenu => (at === 2 ? { dinner: 'kare' } : at === 4 ? { lunch: 'kare' } : {}),
  )
  const without = { days, avoid: ['pork'], allergies: ['milk' as const] }
  const allowed = new Set(eaten(week({ ...without, days: empty() })).map(({ id }) => id))
  for (const amount of [2000, 300_000, 400_000, 500_000]) {
    const found = week({ ...without, ...pesos(amount) })
    assert.equal(found.days[2]?.dinner?.recipeId, 'kare')
    assert.equal(found.days[4]?.lunch?.recipeId, 'kare')
    for (const { id } of eaten(found)) assert.ok(id === 'kare' || allowed.has(id), id)
    assert.deepEqual(menus(found), menus(week({ ...without, ...pesos(amount) })))
  }
})
test('a budget too small names the one that covers the week, and that one does', () => {
  for (const over of [
    {},
    { prices: known },
    { fill: [...MEALS], adults: 4 },
    { fill: ['dinner', 'snack'] as Meal[], like: ['beef', 'peanuts'], balance: true },
    { days: [{ lunch: 'kare' }, { dinner: 'pancit' }, {}] },
    { days: [{ lunch: 'kare', dinner: 'pancit' }], fill: [] },
  ])
    for (const amount of [2000, 60_000, 120_000, 170_000]) {
      const asked = { ...over, ...pesos(amount) }
      const found = week(asked)
      if (found.shop?.fits !== 'over') {
        assert.equal(found.raise, null)
        continue
      }
      assert.ok(found.raise)
      const { amount_minor } = found.raise
      assert.ok(amount_minor % 1000 === 0 && amount_minor >= total(found))
      const next = week({ ...asked, budget: found.raise })
      assert.notEqual(next.shop?.fits, 'over')
      assert.equal(next.raise, null)
    }
  // The smallest that covers it, so no whole ten pesos too many.
  const priced = week({ days: [{ lunch: 'kare' }], fill: [], ...pesos(2000) })
  assert.ok((priced.raise?.amount_minor ?? 0) - total(priced) < 1000)
  // None is named where nothing is planned, or where it would be more than the planner takes.
  assert.equal(week({ days: [{}], fill: [], ...pesos(2000) }).raise, null)
  const dear = week({
    days: [{ lunch: 'kare' }],
    fill: [],
    adults: 12,
    prices: { oxtail: 10_000_000 },
    ...pesos(2000),
  })
  assert.deepEqual([dear.shop?.fits, dear.raise], ['over', null])
})
test('the cheapest dish each time is not always the cheaper week, and the budget named still holds', () => {
  const [pattern] = recipes
  assert.ok(pattern)
  // A pack of each food, at its price. The soup at dinner needs salt and leeks.
  const costs = { salt: 3000, leeks: 1000, beans: 2500, crab: 4000 }
  const dish = (id: string, meal: Meal, foods: string[], liked: number) => ({
    recipe: {
      ...pattern,
      id,
      servings: 2,
      ingredients: foods.map((food) => ({
        id: food,
        ingredientId: food,
        name: { en: food, fil: food },
        prep: { en: '', fil: '' },
        amount: { min: '1', unit: 'g' as const },
      })),
    },
    serving: { meals: [meal], feeds: null },
    liked: Array<string>(liked).fill('x'),
    family: id,
  })
  const dishes = [
    dish('salted', 'lunch', ['salt'], 1),
    dish('beans', 'lunch', ['beans'], 0),
    dish('crab', 'lunch', ['crab'], 2),
    dish('soup', 'dinner', ['salt', 'leeks'], 0),
  ]
  const made = (without: string, amount_minor: number) => {
    const from = dishes.filter(({ recipe }) => recipe.id !== without)
    const collection: Collection = {
      recipes: from.map(({ recipe }) => recipe),
      range: facts.balance.range,
      barred: () => null,
      choice: ({ id }) => from.find(({ recipe }) => recipe.id === id) ?? null,
      pick: (all) => all,
      book: {
        free: [],
        items: Object.fromEntries(
          Object.entries(costs).map(([food, price_minor]) => [
            food,
            { price_minor, size: 100, unit: 'g', step: 100, source: null, measures: { g: '1' } },
          ]),
        ),
      },
    }
    const asked = { ...base, home: [], days: [{}], fill: [...DAILY], ...pesos(amount_minor) }
    const { days, shop, raise } = weekFor(asked, collection)
    return [days[0]?.lunch?.recipeId, shop?.total_minor, shop?.fits, raise?.amount_minor]
  }
  // Beans are the cheaper lunch, but the salt for the other one is in the soup already.
  assert.deepEqual(made('crab', 3000), ['salted', 4000, 'over', 4000])
  assert.deepEqual(made('crab', 4000), ['salted', 4000, 'fits', undefined])
  // The favourite is given up for the lunch that saves most, and only where it does not fit.
  assert.deepEqual(made('', 3000), ['salted', 4000, 'over', 4000])
  assert.deepEqual(made('', 4000), ['salted', 4000, 'fits', undefined])
  assert.deepEqual(made('', 7000), ['salted', 4000, 'fits', undefined])
  assert.deepEqual(made('', 8000), ['crab', 8000, 'fits', undefined])
})
test('a chosen dish that cannot be cooked is named with its reason, and is on no list', () => {
  const days: DayMenu[] = [
    { breakfast: 'adobo', lunch: 'kare', dinner: 'tinola' },
    { lunch: 'sinigang', dinner: 'stew_from_long_ago' },
  ]
  const found = week({ days, fill: [], allergies: ['peanut'], avoid: ['pork'] })
  assert.deepEqual(found.unsuited, [
    { day: 0, meal: 'lunch', recipeId: 'kare', why: 'allergy' },
    { day: 1, meal: 'lunch', recipeId: 'sinigang', why: 'avoid' },
    { day: 1, meal: 'dinner', recipeId: 'stew_from_long_ago', why: 'gone' },
  ])
  assert.deepEqual(menus(found), [{ breakfast: 'adobo', dinner: 'tinola' }, {}])
  const bought = found.shop?.groceries.map((line) => line.ingredientId) ?? []
  for (const own of ['peanuts', 'oxtail', 'bagoong', 'pork', 'tamarind'])
    assert.ok(!bought.includes(own), own)
  assert.equal(found.open, 0)
  // A dish is left out by its own name too, and an allergy is the reason that counts.
  const named = week({ days: [{ lunch: 'kare' }], fill: [], avoid: ['dish_kare'] })
  assert.deepEqual([named.unsuited[0]?.why, named.shop], ['avoid', null])
  const both = week({ days: [{ lunch: 'kare' }], fill: [], avoid: ['dish_kare'], allergies: ['peanut'] })
  assert.equal(both.unsuited[0]?.why, 'allergy')
  // Eight batches of two glasses are as many as the recipe page can make.
  const crowd = week({ days: [{ snack: 'halo', dinner: 'tinola' }], fill: [], adults: 12, kids: 12 })
  assert.deepEqual(crowd.unsuited, [{ day: 0, meal: 'snack', recipeId: 'halo', why: 'people' }])
})
test('a meal somebody chose is never filled over, and one whose dish is gone is open', () => {
  const days: DayMenu[] = [{ breakfast: 'adobo', lunch: 'kare', dinner: 'stew_from_long_ago' }]
  const found = week({ days, allergies: ['peanut'] })
  const [day] = menus(found)
  assert.deepEqual([day?.breakfast, day?.lunch], ['adobo', undefined])
  assert.ok(day?.dinner && !['adobo', 'kare'].includes(day.dinner))
  assert.deepEqual(
    found.unsuited.map(({ meal, why }) => [meal, why]),
    [
      ['lunch', 'allergy'],
      ['dinner', 'gone'],
    ],
  )
  assert.deepEqual([found.open, found.request.days], [0, days])
})
test('a meal no dish is found for stays open and is counted', () => {
  // Aglio e olio is the only Italian lunch and dinner, and nobody eats it twice in a day.
  const found = week({ origin: 'IT', fill: [...MEALS] })
  assert.deepEqual(menus(found), Array(WEEK).fill({ lunch: 'aglio', snack: 'gelato' }))
  assert.equal(found.open, WEEK * 2)
  const none = week({ days: empty(), fill: [] })
  assert.deepEqual([none.shop, none.open, none.days], [null, 0, empty()])
})
test('with an allergy, no dish that has or may have it is ever chosen', () => {
  for (const allergies of [...ALLERGENS.map((one) => [one]), [...ALLERGENS]]) {
    const found = week({ allergies, fill: [...MEALS] })
    for (const { id } of eaten(found)) {
      const recipe = recipes.find((one) => one.id === id)
      assert.ok(recipe)
      const { contains, may } = facts.of(recipe).allergens
      assert.ok(!allergies.some((one) => contains.includes(one) || may.includes(one)), `${id}: ${allergies}`)
    }
    assert.equal(eaten(found).length + found.open, WEEK * MEALS.length)
  }
})
test('tastes choose the version and the order, and never what is left out', () => {
  assert.ok(eaten(week({ meat: 'lamb' })).some(({ id }) => id === 'sinigang_lamb'))
  assert.ok(eaten(week({ like: ['beef'] })).some(({ id }) => id === 'sinigang_beef'))
  // Between dishes used as often, a favourite is cooked first.
  assert.equal(eaten(week({ like: ['peanuts'], fill: ['dinner'] }))[0]?.id, 'kare')
  const without = eaten(week({ like: ['pork'], avoid: ['pork'] }))
  assert.ok(without.length > 0 && !without.some(({ id }) => id === 'sinigang'))
})
test('a request outside the limits is refused', () => {
  const refused = (over: Record<string, unknown>) =>
    assert.throws(
      () => planner.week({ ...base, ...over }),
      (error) => error instanceof StoreError && error.status === 400,
      JSON.stringify(over),
    )
  refused({ days: [] })
  refused({ days: Array(8).fill({}) })
  refused({ days: [{ brunch: 'adobo' }] })
  refused({ days: [{ lunch: '<script>' }] })
  refused({ fill: ['brunch'] })
  refused({ start: '2026-12-26' })
  refused({ text: 'plan my week' })
  refused({ adults: 0, kids: 0 })
  refused({ adults: 13 })
  refused({ allergies: ['sesame'] })
  refused(pesos(-5))
  // An allergy must be sent, even as an empty list: nothing about one is ever assumed.
  refused({ allergies: undefined })
})
test('a full week is worked out quickly', () => {
  const asked = { ...base, fill: [...MEALS], ...pesos(2000), balance: true }
  planner.week(asked)
  const start = performance.now()
  for (let i = 0; i < 5; i++) planner.week(asked)
  const each = (performance.now() - start) / 5
  assert.ok(each < 150, `${each} ms`)
})

test('a week for a vegetarian or for halal holds only dishes that suit, and what was kept by hand gives way', () => {
  const meatless = ['aglio', 'gelato', 'halo', 'pears']
  for (const { id } of eaten(week({ diet: 'vegetarian' }))) assert.ok(meatless.includes(id), id)
  assert.ok(eaten(week({ diet: 'vegetarian' })).length > 0)
  const halal = eaten(week({ diet: 'halal' })).map(({ id }) => id)
  assert.ok(!halal.includes('sinigang'))
  const days = empty()
  days[0] = { lunch: 'sinigang', dinner: 'aglio' }
  const own = eaten(week({ diet: 'vegetarian', days, fill: [] }))
  assert.deepEqual(
    own.map(({ id }) => id),
    ['aglio'],
  )
})
