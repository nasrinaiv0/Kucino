import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { Facts } from '../../apps/api/facts.ts'
import { Planner } from '../../apps/api/plans.ts'
import { distance, macrosOf } from '../../packages/calculation/macros.ts'
import { ALLERGENS, type Allergen, type Nutrition } from '../../packages/contracts/nutrition.ts'
import type { Plan, PlanRequest } from '../../packages/contracts/plan.ts'
import { mayHold } from '../../packages/domain/allergens.ts'
import { readRequest } from '../../packages/domain/ask.ts'
import { FOODS, PLAIN } from '../../packages/domain/foods.ts'

const facts = new Facts()
const planner = new Planner(readCandidates)
const base: PlanRequest = {
  budget: { amount_minor: 500_000, currency: 'PHP' },
  adults: 2,
  kids: 0,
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
const ids = (found: Plan) => found.dishes.map((one) => one.recipeId)
const recipe = (id: string) => {
  const found = readCandidates().find((one) => one.id === id)
  assert.ok(found, id)
  return found
}
const holds = (id: string, allergy: Allergen) => {
  const { contains, may } = facts.of(recipe(id)).allergens
  return contains.includes(allergy) || may.includes(allergy)
}
const read = (text: string) => readRequest(text, [])

test('no dish that has or may have an allergen is ever suggested, for any meal or for the day', async () => {
  for (const allergy of ALLERGENS)
    for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
      const found = await plan({ allergies: [allergy], meal })
      const days = found.dishes.flatMap(({ day }) => day.flatMap(({ recipeId }) => recipeId ?? []))
      for (const id of [...ids(found), ...days]) assert.ok(!holds(id, allergy), `${id} and ${allergy}`)
      assert.deepEqual(found.request.allergies, [allergy])
    }
})
test('an allergy also takes a dish off the menu that was picked before', async () => {
  const before = await plan({ menu: { lunch: 'kare', dinner: 'tinola' } })
  assert.equal(before.menu?.courses.length, 2)
  const after = await plan({ menu: { lunch: 'kare', dinner: 'tinola' }, allergies: ['peanut'] })
  assert.deepEqual(
    after.menu?.courses.map(({ recipeId }) => recipeId),
    ['tinola'],
  )
})
test('an ingredient nobody looked at counts as a risk', () => {
  const book = { foods: { soy: { contains: ['soy' as const] } }, none: ['rice'] }
  assert.equal(mayHold(['rice'], ['milk'], book), false)
  assert.equal(mayHold(['rice', 'soy'], ['milk'], book), false)
  assert.equal(mayHold(['rice', 'soy'], ['soy'], book), true)
  assert.equal(mayHold(['rice', 'mystery'], ['milk'], book), true)
  assert.equal(mayHold(['rice', 'mystery'], [], book), false)
})
test('how many dishes an allergy took out is counted, and all of them can be', async () => {
  const meals: Record<string, { meals: string[] }> = JSON.parse(readFileSync('content/meals.json', 'utf8'))
  const shelves: Record<string, { of?: string }> = JSON.parse(readFileSync('content/shelves.json', 'utf8'))
  // Versions of one dish, such as sinigang with beef, are one dish to the person choosing.
  const dinners = new Set(
    Object.entries(meals).flatMap(([id, one]) =>
      one.meals.includes('dinner') ? [shelves[id]?.of ?? id] : [],
    ),
  ).size
  assert.equal((await plan()).leftOut, 0)
  const found = await plan({ allergies: ['fish'] })
  assert.ok(found.leftOut > 0)
  assert.equal(found.leftOut + found.dishes.length, dinners)
  const none = await plan({ allergies: [...ALLERGENS] })
  assert.deepEqual([none.dishes, none.leftOut], [[], dinners])
  assert.deepEqual(none.suggestions, [])
})
test('a request with an allergen Kucino does not know is refused, not ignored', async () => {
  await assert.rejects(planner.plan({ ...base, allergies: ['sesame'] }))
})
test('an app from before this change still gets a plan', async () => {
  const { allergies: _a, like: _l, balance: _b, ...old } = base
  const found = await planner.plan(old)
  assert.deepEqual([found.request.allergies, found.request.like, found.request.balance], [[], [], false])
})

test('typed allergies become allergens, wherever the food stands in the line', () => {
  const said = (text: string) => read(text).allergens
  assert.deepEqual(said('allergic to shrimp and eggs'), ['egg', 'shrimp'])
  assert.deepEqual(said('my son has a peanut allergy'), ['peanut'])
  assert.deepEqual(said('we are lactose intolerant'), ['milk'])
  assert.deepEqual(said('shrimp allergy, 500 for 2'), ['shrimp'])
  assert.deepEqual(said('may allergy ako sa hipon at itlog'), ['egg', 'shrimp'])
  assert.deepEqual(said('allergico al latte e alle arachidi'), ['milk', 'peanut'])
  assert.deepEqual(said('allergies: milk, wheat'), ['milk', 'wheat'])
  assert.deepEqual(said('allergic to all dairy products'), ['milk'])
  assert.deepEqual(said('allergic to seafood'), ['fish', 'shrimp'])
  assert.deepEqual(said('allergic to coconut milk'), ['coconut'])
  assert.deepEqual(said('allergic to peanut butter'), ['peanut'])
  assert.deepEqual(said('I am celiac'), ['wheat'])
  for (const text of ['allergic to shrimp', 'peanut allergy', 'I am celiac'])
    assert.equal(read(text).allergy, true, text)
  // It is an allergy, not a dislike, so it does not land among the things merely left out.
  assert.equal(read('allergic to shrimp').avoid, undefined)
  assert.equal(read('allergic to shrimp').unknown, undefined)
})
test('however an allergy is written, no food named with it is lost', () => {
  const said = (text: string) => read(text).allergens
  // Named before the word, as many as there are.
  assert.deepEqual(said('we have egg and milk allergies'), ['milk', 'egg'])
  assert.deepEqual(said('egg, milk and shrimp allergy'), ['milk', 'egg', 'shrimp'])
  assert.deepEqual(said('no peanuts (allergy)'), ['peanut'])
  assert.deepEqual(said("ho un'allergia alle arachidi"), ['peanut'])
  assert.deepEqual(said("mia figlia è allergica all'uovo"), ['egg'])
  // With other words close behind.
  assert.deepEqual(said('allergic to milk 900 for 4'), ['milk'])
  assert.deepEqual(said('allergic to milk dinner'), ['milk'])
  assert.deepEqual(said('allergic to shrimp and we are 4 people'), ['shrimp'])
  assert.deepEqual(said('my son is allergic to shrimp and my daughter to milk'), ['milk', 'shrimp'])
  // However the list is divided.
  assert.deepEqual(said('allergic to shrimp/eggs & milk'), ['milk', 'egg', 'shrimp'])
  assert.deepEqual(said('allergies: shrimp; eggs. milk'), ['milk', 'egg', 'shrimp'])
  assert.deepEqual(said('allergic to shrimp but also eggs'), ['egg', 'shrimp'])
  assert.deepEqual(said('allergic to anything with milk'), ['milk'])
  assert.deepEqual(said('allergic to food with peanuts'), ['peanut'])
  for (const text of [
    'allergic to milk 900 for 4',
    'allergic to milk dinner',
    'allergic to shrimp and we are 4 people',
    'my son is allergic to shrimp and my daughter to milk',
    'allergic to anything with milk',
    'allergic to food with peanuts',
    'we have egg and milk allergies',
  ])
    assert.deepEqual(
      [read(text).unknown, read(text).like, read(text).home],
      [undefined, undefined, undefined],
      text,
    )
  assert.equal(read('allergic to milk 900 for 4').budget, 90_000)
  // Two people, two allergies.
  assert.deepEqual(said('my husband is lactose intolerant and my kid has a shrimp allergy'), [
    'milk',
    'shrimp',
  ])
  assert.deepEqual(said("I'm allergic to milk and my kid has a shrimp allergy"), ['milk', 'shrimp'])
  // The food is said first, and the reason after it.
  for (const text of [
    'no shrimp please, allergic',
    "no shrimp, I'm allergic",
    "no shrimp because I'm allergic to it",
    'no shrimp and no eggs, allergic to both',
  ])
    assert.ok(said(text)?.includes('shrimp') && !read(text).unknown, text)
  assert.deepEqual(said('may allergy sa itlog ang anak ko'), ['egg'])
  assert.deepEqual(said('bawal sa akin ang hipon'), ['shrimp'])
  assert.deepEqual(said('hindi ako pwede sa gatas'), ['milk'])
  assert.deepEqual(said('allergic to soya sauce'), ['soy'])
  // Food that must be free of something, and food someone cannot have.
  assert.deepEqual(said('gluten-free dinner'), ['wheat'])
  assert.deepEqual(said('dairy free, 500 for 2'), ['milk'])
  assert.deepEqual(said("my daughter can't have milk"), ['milk'])
  assert.deepEqual(said('my daughter can’t eat eggs'), ['egg'])
  // "Nuts" is said of peanuts and of the nuts of trees. Both are left out.
  assert.deepEqual(
    [said('allergic to nuts'), read('allergic to nuts').unknown],
    [['peanut', 'nut'], undefined],
  )
  assert.deepEqual(said('allergic to almonds and walnuts'), ['nut'])
  assert.deepEqual(said('allergica alla frutta a guscio'), ['nut'])
  assert.deepEqual(said('allergic to coconut'), ['coconut'])
})
test('not having a food is not disliking it, and not liking a dish asks for another', () => {
  const pantry = [{ ids: ['rice'], names: ['rice', 'Steamed rice'] }]
  assert.equal(readRequest("I don't have rice", pantry).avoid, undefined)
  assert.deepEqual(readRequest("I don't like rice", pantry).avoid, [{ word: 'rice', ids: ['rice'] }])
  assert.deepEqual(readRequest('I don’t like this one', pantry), { next: true })
})
test('what someone does not want is never taken for what they like', () => {
  const pantry = [{ ids: ['peanuts'], names: ['Peanuts'] }]
  for (const text of [
    'nothing with peanuts',
    'no dishes with peanuts',
    "I don't want anything with peanuts",
    'avoid food with peanuts',
    'no pancit with peanuts',
  ])
    assert.equal(readRequest(text, pantry).like, undefined, text)
  for (const text of ['nothing with peanuts', 'no dishes with peanuts', "I don't want anything with peanuts"])
    assert.deepEqual(readRequest(text, pantry).avoid?.[0]?.ids, ['peanuts'], text)
})
test('a dish can be asked for, or left out, by its name', async () => {
  const wanted = await plan({ text: 'gusto ko ng kare-kare' })
  assert.deepEqual([wanted.request.like, wanted.understood?.missing], [['dish_kare'], undefined])
  assert.deepEqual([ids(wanted)[0], wanted.dishes[0]?.liked], ['kare', ['dish_kare']])
  // Any version of it counts: the one that is cooked follows the other wishes.
  const soup = await plan({ text: 'I like sinigang', meat: 'beef' })
  assert.deepEqual([soup.request.like, ids(soup)[0]], [['dish_sinigang'], 'sinigang_beef'])
  const none = await plan({ text: 'no sinigang' })
  assert.ok(!ids(none).some((id) => id.startsWith('sinigang')) && none.dishes.length > 0)
  assert.equal(none.understood?.unknown, undefined)
  // Liked and then not allowed: it goes from the favourites too.
  const gone = await plan({ like: ['dish_kare'], allergies: ['peanut'] })
  assert.deepEqual(gone.request.like, [])
})
test('an allergy Kucino has no list for is said, never matched to something near it', () => {
  assert.deepEqual(read('allergic to sesame').unknown, ['sesame'])
  assert.equal(read('allergic to sesame').allergens, undefined)
  assert.deepEqual(read('allergic to celery and milk').unknown, ['celery'])
  assert.deepEqual(read('allergic to celery and milk').allergens, ['milk'])
  // Almond milk is nuts and not milk. Crab is shellfish.
  assert.deepEqual(
    [read('allergic to almond milk').allergens, read('tree nut allergy').allergens],
    [['nut'], ['nut']],
  )
  assert.deepEqual(
    [read('allergic to crab').allergens, read('allergic to crab').unknown],
    [['shrimp'], undefined],
  )
})
test('having no allergy names none, and takes none away', async () => {
  for (const text of [
    'no allergies',
    'I am not allergic to milk',
    'wala akong allergy',
    'nessuna allergia',
  ]) {
    const said = read(text)
    assert.deepEqual([said.allergy, said.allergens, said.unknown], [undefined, undefined, undefined], text)
  }
  assert.deepEqual(read('not allergic to milk but allergic to eggs').allergens, ['egg'])
  const kept = await plan({ allergies: ['milk'], text: 'no allergies' })
  assert.deepEqual(kept.request.allergies, ['milk'])
})
test('typed favourites and a wish for balance are read in three languages', () => {
  const liked = (text: string) => read(text).like?.flatMap(({ ids: found }) => found)
  assert.deepEqual(liked('I like chicken and garlic'), ['chicken', 'garlic'])
  assert.deepEqual(liked('gusto ko ng manok'), ['chicken'])
  assert.deepEqual(liked('mi piace il pollo'), ['chicken'])
  assert.deepEqual(liked('my favorites are beef, noodles'), ['beef', 'noodles'])
  assert.deepEqual(liked('800 for 4, dinner with shrimp'), ['shrimp'])
  assert.deepEqual(liked('I want to cook eggplant'), ['eggplant'])
  assert.equal(liked("I don't like chicken"), undefined)
  assert.equal(liked('non mi piace il pollo'), undefined)
  assert.equal(liked('dinner with my family'), undefined)
  assert.deepEqual(liked('I like chicken but no garlic'), ['chicken'])
  assert.deepEqual(read('I love salmon').missing, ['salmon'])
  assert.equal(read('I like it').missing, undefined)
  for (const text of ['balanced macros', 'balance my macros', 'balanseng pagkain', 'pasto bilanciato'])
    assert.equal(read(text).balance, true, text)
  for (const text of ['no macros', 'not balanced', 'senza macro'])
    assert.equal(read(text).balance, false, text)
  assert.equal(read('no macros').unknown, undefined)
  assert.equal(read('800 for 4').balance, undefined)
})
test('one line can carry all of it', async () => {
  const found = await plan({ text: '900 for 4, allergic to peanuts, I like chicken, balanced macros' })
  const { budget, adults, allergies, like, balance } = found.request
  assert.deepEqual(
    [budget?.amount_minor, adults, allergies, like, balance],
    [90_000, 4, ['peanut'], ['chicken'], true],
  )
  assert.equal(found.unclear, false)
})

test('dishes with a favourite come first, among those the budget covers', async () => {
  const usual = await plan()
  assert.notEqual(ids(usual)[0], 'kare')
  const found = await plan({ like: ['peanuts'] })
  assert.equal(ids(found)[0], 'kare')
  assert.deepEqual(found.dishes[0]?.liked, ['peanuts'])
  // A favourite is a wish and not a rule: the other dishes are still there.
  assert.equal(found.dishes.length, usual.dishes.length)
  // It never pushes a dish the budget does not cover past one that it does.
  const tight = await plan({ like: ['peanuts'], budget: { amount_minor: 30_000, currency: 'PHP' } })
  const fits = tight.dishes.map(({ fits: fit }) => fit !== 'over')
  assert.deepEqual(
    fits,
    [...fits].sort((a, b) => Number(b) - Number(a)),
  )
})
test('a favourite meat picks the version of the dish, and the meat chosen in the settings still wins', async () => {
  assert.ok(ids(await plan({ like: ['beef'] })).includes('sinigang_beef'))
  assert.ok(ids(await plan({ like: ['beef'], meat: 'lamb' })).includes('sinigang_lamb'))
})
test('a favourite never brings back what an allergy or a dislike leaves out', async () => {
  const allergic = await plan({ like: ['shrimp', 'chicken'], allergies: ['shrimp'] })
  assert.deepEqual(allergic.request.like, ['chicken'])
  assert.ok(!ids(allergic).some((id) => holds(id, 'shrimp')))
  assert.deepEqual((await plan({ like: ['chicken'], text: 'no chicken' })).request.like, [])
  // Changing one's mind about a dislike works. An allergy only goes where it was set.
  const back = await plan({ avoid: ['chicken'], text: 'I like chicken' })
  assert.deepEqual([back.request.avoid, back.request.like], [[], ['chicken']])
  assert.deepEqual((await plan({ allergies: ['shrimp'], text: 'I love shrimp' })).request.allergies, [
    'shrimp',
  ])
})
test('every food in a dish that can be planned is a favourite to pick or plainly not one', () => {
  const known = new Set([...FOODS.flatMap((food) => food.ids), ...PLAIN])
  const meals: Record<string, unknown> = JSON.parse(readFileSync('content/meals.json', 'utf8'))
  for (const one of readCandidates().filter(({ id }) => meals[id]))
    for (const { ingredientId } of one.ingredients) assert.ok(known.has(ingredientId), ingredientId)
  assert.equal(new Set(FOODS.map(({ id }) => id)).size, FOODS.length)
})

const made = (protein: number, carbs: number, fat: number, over: Partial<Nutrition> = {}): Nutrition => {
  const energy = protein * 4 + carbs * 4 + fat * 9
  const share = (grams: number, each: number) => Math.round((grams * each * 100) / energy)
  return {
    amounts: { energy, protein, carbs, fat, saturated: 0, fibre: 0, sugar: 0, sodium: 0 },
    shares: { protein: share(protein, 4), carbs: share(carbs, 4), fat: share(fat, 9) },
    atLeast: [],
    servings: 2,
    estimated: false,
    uncounted: [],
    similar: [],
    source: { title: '', url: '' },
    ...over,
  }
}
const { balance: ranges } = facts
test('balanced means every macro is inside its published range, and nothing is left uncounted', () => {
  assert.match(ranges.source.url, /^https:\/\/www\.nationalacademies\.org\//)
  assert.deepEqual(ranges.range, {
    protein: { min: 10, max: 35 },
    carbs: { min: 45, max: 65 },
    fat: { min: 20, max: 35 },
  })
  const good = macrosOf([made(25, 60, 15)], ranges.range)
  assert.deepEqual([good?.state, good?.low, good?.high], ['balanced', [], []])
  assert.equal(good && distance(good, ranges.range), 0)
  const fatty = macrosOf([made(20, 10, 40)], ranges.range)
  assert.deepEqual([fatty?.state, fatty?.low, fatty?.high], ['off', ['carbs'], ['fat']])
  assert.ok(fatty && distance(fatty, ranges.range) > 0)
  // Rice "as needed" has no amount, so what is known is too little to judge by.
  const part = macrosOf([made(25, 60, 15, { atLeast: ['carbs', 'energy'] })], ranges.range)
  assert.deepEqual([part?.state, part?.atLeast, part?.low], ['partly', ['carbs'], []])
  // A batch nobody can divide, or a dish without numbers, gives none.
  assert.equal(macrosOf([made(1, 1, 1, { servings: null })], ranges.range), null)
  assert.equal(macrosOf([null], ranges.range), null)
  assert.equal(macrosOf([], ranges.range), null)
})
test('the macros of a day are the sum of its dishes, one adult serving of each', () => {
  const day = macrosOf([made(20, 10, 40), made(10, 90, 2)], ranges.range)
  assert.deepEqual(day?.grams, { protein: 30, carbs: 100, fat: 42 })
  assert.equal((day?.shares.protein ?? 0) + (day?.shares.carbs ?? 0) + (day?.shares.fat ?? 0), 100)
  assert.equal(day?.energy, 30 * 4 + 100 * 4 + 42 * 9)
})
test('with balance on, balanced dishes lead, and the day is built towards the ranges', async () => {
  const usual = await plan()
  const found = await plan({ balance: true })
  assert.equal(found.dishes[0]?.macros?.state, 'balanced')
  const states = found.dishes.map(({ macros }) => macros?.state === 'balanced')
  assert.deepEqual(
    states,
    [...states].sort((a, b) => Number(b) - Number(a)),
  )
  // The same numbers as on the recipe page.
  const [best] = found.dishes
  assert.ok(best)
  const page = facts.of(recipe(best.recipeId)).nutrition
  assert.deepEqual(best.macros?.shares, page?.shares)
  assert.equal(best.macros?.grams.protein, page?.amounts.protein)
  // Of the versions of one dish, the one nearest the ranges is offered.
  assert.ok(ids(found).includes('sinigang_chicken') && ids(usual).includes('sinigang'))
  // The whole day comes at least as near as the day that only looks at the price.
  const near = (one: Plan) => (one.menu?.macros ? distance(one.menu.macros, ranges.range) : Number.NaN)
  const plainDay = await plan({ balance: false, text: 'whole day', menu: {} })
  const day = await plan({ balance: true, text: 'whole day', menu: {} })
  assert.ok(day.menu && day.menu.courses.length === 3)
  assert.ok(near(day) <= near(plainDay), `${near(day)} and ${near(plainDay)}`)
  assert.deepEqual(day.balance.range, ranges.range)
})
test('someone who asked for the cheapest still gets the cheapest first', async () => {
  const cheap = await plan({ sort: 'cheapest', balance: true, like: ['peanuts'] })
  const totals = cheap.dishes.map(({ total_minor }) => total_minor)
  assert.deepEqual(
    totals,
    [...totals].sort((a, b) => a - b),
  )
})
test('nobody is asked to leave out a food they have just called a favourite', async () => {
  const kinds = ({ suggestions }: Plan) => suggestions.map(({ kind }) => kind)
  const ask: Partial<PlanRequest> = { meal: 'dinner', budget: { amount_minor: 50_000, currency: 'PHP' } }
  assert.ok(kinds(await plan({ ...ask })).includes('without'))
  assert.ok(!kinds(await plan({ ...ask, like: ['chicken'] })).includes('without'))
})
test('asking for favourites or balance ends "cheapest first", which pays no heed to them', async () => {
  const cheap: Partial<PlanRequest> = { sort: 'cheapest' }
  assert.equal((await plan({ ...cheap, text: 'I love chicken' })).request.sort, 'value')
  assert.equal((await plan({ ...cheap, text: 'balanced macros please' })).request.sort, 'value')
  assert.equal((await plan({ ...cheap, text: 'for 3 people' })).request.sort, 'cheapest')
  assert.equal((await plan({ text: 'I love chicken, cheapest' })).request.sort, 'cheapest')
})
