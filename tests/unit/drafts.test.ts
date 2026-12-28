import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { z } from 'zod'
import { Drafts, readDrafts } from '../../apps/api/drafts.ts'
import { soonValues } from '../../apps/mobile/menu/find.ts'
import { serveDraft } from '../../packages/calculation/draft.ts'
import { handy, written } from '../../packages/calculation/kitchen.ts'
import type { Draft } from '../../packages/contracts/draft.ts'
import type { Unit } from '../../packages/contracts/recipe.ts'
import { parseDraft } from '../../packages/domain/draft.ts'
import { diets, dishes } from '../../tools/menu.ts'

const json = (name: string): unknown => JSON.parse(readFileSync(`content/menu/${name}.json`, 'utf8'))
const drafts = readDrafts()
const vegetarian = z.object({ vegetarian: z.object({ dishes: z.array(z.string()) }) }).parse(json('menus'))
  .vegetarian.dishes
const [known, eaten] = [dishes.parse(json('dishes')), diets.parse(json('diet'))]

/** The first three menus of the book. Menus 4 to 10 came on 28 December 2026 and their recipes are being written. */
const FIRST = 60
test('The Vegetarian Table has no meat, its first three menus have their recipes, and the first goes round twenty countries', () => {
  assert.equal(vegetarian.length, 200)
  assert.equal(new Set(vegetarian).size, 200)
  const written = new Set(drafts.map(({ id }) => id))
  assert.deepEqual(
    vegetarian.slice(0, FIRST).filter((id) => !written.has(id)),
    [],
  )
  assert.equal(new Set(vegetarian.slice(0, 20).map((id) => known[id]?.country.join())).size, 20)
  for (const id of vegetarian) {
    assert.equal(eaten[id]?.vegetarian, true, id)
    assert(!eaten[id]?.contains.some((name) => name === 'fish' || name === 'shrimp'), id)
  }
})
test('the only dishes still to come are named here, with the reason', () => {
  const whole = ['adobo', 'halo', 'kare', 'sinigang'] // These have a recipe in content/recipes.
  const written = new Set([...whole, ...drafts.map(({ id }) => id)])
  // Its stones are heated to 230 °C and closed in a pot. Nobody has shown us that this is safe at home.
  // The new dishes of the vegetarian menu wait for their recipes and show as "Coming soon" until then.
  const later = new Set(vegetarian.slice(FIRST))
  const missing = Object.keys(known).filter((id) => !written.has(id))
  assert.deepEqual(
    missing.filter((id) => !later.has(id)),
    ['khorkhog'],
  )
  assert(missing.length <= 127, 'a dish that had a recipe has lost it')
})
test('the place of a dish does not say its country a second time', () => {
  const name = new Intl.DisplayNames('en', { type: 'region' })
  for (const { id, place } of drafts)
    for (const country of known[id]?.country ?? [])
      assert(!place?.en.split(', ').includes(name.of(country) ?? country), `${id}: ${place?.en}`)
})
const foods = (draft: Draft) => draft.parts.flatMap(({ lines }) => lines.map(({ food }) => food.en))
test('a dish vegetarians are shown names nothing that comes from an animal’s body', () => {
  // Said to warn about it ("no fish sauce", "without lard") is fine in a note, never as a food.
  const never =
    /\b(?:meat|beef|veal|pork|bacon|ham|pancetta|lardons?|chorizo|chouriço|sausages?|lard|suet|marrow|chicken|duck|lamb|rabbit|fish|cod|salmon|herrings?|shrimps?|prawns?|mussels|squid|octopus|anchov\w+|oyster sauce|gelatine?|dashi)\b/i
  for (const draft of drafts.filter(({ id }) => eaten[id]?.vegetarian === true))
    for (const food of foods(draft)) assert.doesNotMatch(food, never, `${draft.id}: ${food}`)
})
test('a dish shown as halal-friendly names no pork and no alcohol', () => {
  const never =
    /\b(?:pork|bacon|ham|pancetta|lardons?|lard|chorizo|chouriço|prosciutto|speck|blood|wine|beer|ale|stout|lager|cider|rum|brandy|cognac|kirsch|whisky|whiskey|sherry|marsala|port|vodka|liqueur|calvados|champagne|aquavit|raki)\b(?! vinegar)/i
  for (const draft of drafts.filter(({ id }) => eaten[id]?.halal === true))
    for (const food of foods(draft)) assert.doesNotMatch(food, never, `${draft.id}: ${food}`)
})
test('the owner’s book is kept whole: its page, its time and what one serving holds', () => {
  const book = drafts.filter((draft) => draft.book)
  assert.equal(book.length, 200)
  assert.equal(new Set(book.map((draft) => draft.book?.page)).size, 200)
  for (const draft of book) {
    assert('total' in draft.minutes && draft.nutrition && draft.portion, draft.id)
    const { energy, protein, carbs, fat } = draft.nutrition
    const counted = protein * 4 + carbs * 4 + fat * 9
    // Alcohol, fibre and rounding explain a little. More would be a number read wrongly.
    assert(Math.abs(counted - energy) <= Math.max(45, energy * 0.16), `${draft.id}: ${energy} or ${counted}`)
    const { shares } = serveDraft(draft, '1', 'en').nutrition ?? {}
    assert(shares && shares.protein + shares.carbs + shares.fat === 100, draft.id)
  }
})
test('an amount for other people is one a scale or a spoon can show', () => {
  const handled = (min: string, unit: Unit) => {
    const [n = 1, d = 1] = min.split('/').map(Number)
    return handy([n, d], unit)
  }
  assert.deepEqual(handled('91/40', 'kg'), [57, 25])
  assert.deepEqual(handled('435/4', 'g'), [109, 1])
  assert.deepEqual(handled('1/20', 'g'), [1, 20])
  assert.deepEqual(handled('7/8', 'tsp'), [7, 8])
  assert.deepEqual(handled('21/16', 'tsp'), [5, 4])
  assert.deepEqual(handled('7/5', 'piece'), [3, 2])
  assert.deepEqual(handled('1/24', 'piece'), [1, 4])
  assert.deepEqual(handled('10/3', 'piece'), [10, 3])
  assert.deepEqual(handled('5/2', 'leaf'), [5, 2])
  assert.equal(written([13, 10], 'en'), '1.3')
  assert.equal(written([13, 10], 'it'), '1,3')
})
test('amounts follow the number of people, in the words of each language', () => {
  const menu = new Drafts()
  const four = menu.serve('palak_paneer', 'en')
  const line = (data: typeof four, food: string) =>
    data.parts.flatMap(({ lines }) => lines).find((one) => one.food === food)?.measurement
  assert.equal(four.portions, '4')
  assert.equal(line(four, 'Spinach'), '500 g')
  assert.equal(line(menu.serve('palak_paneer', 'en', '2'), 'Spinach'), '250 g')
  assert.equal(line(menu.serve('palak_paneer', 'en', '1'), 'Ghee'), '¾ tbsp')
  assert.equal(menu.serve('falafel', 'it', '4').locale, 'it')
  for (const people of ['0', '25', '2.5', '1/2', ' 4', 'x'])
    assert.throws(() => menu.serve('falafel', 'en', people), { status: 422 })
  assert.throws(() => menu.serve('adobo', 'en'), { status: 404 })
})
test('what the writer was unsure of stays with the reviewers', () => {
  const draft = drafts.find(({ unsure }) => unsure)
  assert(draft)
  const served = JSON.stringify(serveDraft(draft, '4', 'en'))
  assert(!served.includes('unsure') && !served.includes('checked'))
})
test('a recipe that breaks a rule is refused', () => {
  const draft = drafts.find(({ book }) => !book)
  assert(draft)
  assert.throws(() => parseDraft({ ...draft, serves: 0 }))
  assert.throws(() => parseDraft({ ...draft, extra: true }))
  const long = { en: 'word '.repeat(26).trim(), fil: 'x', it: 'x' }
  assert.throws(() => parseDraft({ ...draft, steps: draft.steps.map((step) => ({ ...step, text: long })) }))
})
test('only a dish with a recipe is found by its diet and its time', () => {
  const dish = {
    ...{ id: 'x', name: 'X', country: ['IN'], type: null, main: [], suits: ['vegetarian' as const] },
    ...{ contains: [], may: [], photos: [], ingredients: null, finished: true },
  }
  assert.deepEqual(soonValues(dish).diet, [])
  const ready = soonValues({ ...dish, recipe: true, minutes: 20 })
  assert.deepEqual(
    [ready.diet, ready.time.includes('30'), ready.time.includes('15')],
    [['vegetarian'], true, false],
  )
})
