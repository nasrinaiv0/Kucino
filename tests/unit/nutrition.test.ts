import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { allergenBook, Facts, foodBook } from '../../apps/api/facts.ts'
import { eaten, type Food, type FoodBook, nutritionOf } from '../../packages/calculation/nutrition.ts'
import type { Allergen } from '../../packages/contracts/nutrition.ts'
import type { Line, Recipe } from '../../packages/contracts/recipe.ts'

const read = (name: string): unknown => JSON.parse(readFileSync(`content/${name}.json`, 'utf8'))
const recipes = readCandidates()
const recipe = (id: string) => {
  const found = recipes.find((one) => one.id === id)
  assert.ok(found)
  return found
}
const plain: Food['per100'] = {
  energy: 100,
  protein: 10,
  carbs: 5,
  fat: 4,
  saturated: 1,
  fibre: 1,
  sugar: 2,
  sodium: 50,
}
const line = (id: string, amount: Line['amount']): Line => ({
  id,
  ingredientId: id,
  name: { en: id, fil: id },
  prep: { en: '', fil: '' },
  amount,
})
const book = (foods: FoodBook['foods'], rest: Partial<FoodBook> = {}): FoodBook => ({
  source: { title: 'Table', url: 'https://example.org/' },
  foods,
  nothing: ['water'],
  discarded: {},
  instead: {},
  adds: {},
  ...rest,
})
const dish = (ingredients: Line[], servings: number | null = 2): Recipe => ({
  ...recipe('aglio'),
  id: 'dish',
  servings,
  ingredients,
})

test('a line weighs what is eaten of it', () => {
  const food = { per100: plain, edible: 0.5, density: 1.2, measures: { cup: 80, piece: 100 } }
  const weigh = (min: string, unit: 'kg' | 'lb' | 'piece' | 'cup' | 'ml' | 'tbsp' | 'leaf', max?: string) =>
    eaten({ ingredientId: 'x', amount: { min, unit, ...(max ? { max } : {}) } }, food, {
      x: { unit: 'ml', measures: { tbsp: '15', leaf: '1' } },
    })
  assert.equal(weigh('1', 'kg'), 500, 'peel and bone come off what is bought whole')
  assert.equal(weigh('2', 'piece'), 100)
  assert.equal(weigh('1/2', 'cup'), 40, 'a cup is measured ready to use')
  assert.equal(weigh('10', 'ml'), 12)
  assert.equal(weigh('2', 'tbsp'), 36, 'the planner knows a spoon in ml')
  assert.equal(weigh('1', 'piece', '3'), 100, 'a range counts at its middle')
  assert.equal(Math.round(weigh('1', 'lb') ?? 0), 227)
  assert.equal(eaten({ ingredientId: 'x', amount: null }, food, {}), null)
  assert.equal(eaten({ ingredientId: 'y', amount: { min: '1', unit: 'pack' } }, food, {}), null)
})

test('a serving is the sum of the ingredients divided by the people', () => {
  const made = nutritionOf(
    dish([line('a', { min: '400', unit: 'g' })]),
    book({ a: { per100: plain } }),
    {},
    9,
  )
  assert.ok(made)
  assert.equal(made.servings, 2, 'the recipe’s own number wins')
  assert.equal(made.estimated, false)
  assert.deepEqual(made.amounts, {
    energy: 200,
    protein: 20,
    carbs: 10,
    fat: 8,
    saturated: 2,
    fibre: 2,
    sugar: 4,
    sodium: 100,
  })
  assert.deepEqual(made.shares, { protein: 41, carbs: 21, fat: 38 })
  const batch = nutritionOf(
    dish([line('a', { min: '400', unit: 'g' })], null),
    book({ a: { per100: plain } }),
    {},
    null,
  )
  assert.equal(batch?.servings, null)
  assert.equal(batch?.amounts.energy, 400)
})

test('what cannot be counted is named, and what it would have added is marked', () => {
  const made = nutritionOf(
    dish([
      line('a', { min: '400', unit: 'g' }),
      line('water', { min: '2', unit: 'cup' }),
      line('salt', null),
      line('b', { min: '1', unit: 'pack' }),
      line('unknown', { min: '1', unit: 'g' }),
    ]),
    book({ a: { per100: plain, similar: true }, b: { per100: plain } }, { adds: { salt: ['sodium'] } }),
    {},
    null,
  )
  assert.deepEqual(made?.uncounted, ['salt', 'b', 'unknown'])
  assert.deepEqual(made?.similar, ['a'])
  assert.deepEqual(made?.atLeast, ['sodium'])
  assert.equal(nutritionOf(dish([line('salt', null)]), book({}), {}, null), null)
})

test('a blank in the food table shows as more only when it could matter', () => {
  const of = (grams: string) =>
    nutritionOf(
      dish([line('a', { min: grams, unit: 'g' })]),
      book({ a: { per100: { ...plain, sugar: null } } }),
      {},
      null,
    )?.atLeast
  assert.deepEqual(of('10'), [])
  assert.deepEqual(of('100'), ['sugar'])
})

test('salt in the pasta water is not counted as eaten', () => {
  const made = new Facts().of(recipe('aglio')).nutrition
  assert.deepEqual(made?.uncounted, ['salt'])
  assert.ok((made?.amounts.sodium ?? 0) < 50)
  assert.ok(made?.atLeast.includes('sodium'), 'some of it does stay')
})

test('every published dish gets facts that hold together', () => {
  const facts = new Facts()
  for (const one of recipes) {
    const made = facts.of(one).nutrition
    assert.ok(made, one.id)
    const { protein, carbs, fat, saturated, fibre, energy } = made.amounts
    assert.ok(energy > 0 && Number.isInteger(energy), one.id)
    assert.ok(saturated <= fat && fibre <= carbs, one.id)
    assert.equal(made.shares.protein + made.shares.carbs + made.shares.fat, 100, one.id)
    // Energy from the table and energy from the macros are two routes to one number.
    const byMacros = protein * 4 + carbs * 4 + fat * 9
    assert.ok(Math.abs(byMacros - energy) <= energy * 0.12, `${one.id}: ${byMacros} and ${energy}`)
    const ids = one.ingredients.map(({ id }) => id)
    for (const id of [...made.uncounted, ...made.similar]) assert.ok(ids.includes(id), id)
    assert.equal(made.estimated, one.servings === null && made.servings !== null, one.id)
  }
})

test('a snack says what one serving holds, and by how many it was shared', () => {
  const facts = new Facts()
  const shared = (id: string) => {
    const made = facts.of(recipe(id)).nutrition
    return [made?.servings, made?.estimated]
  }
  // Two glasses a batch, by the note in the recipe. Six pears, by Kucino's own estimate.
  assert.deepEqual(
    [shared('halo'), shared('gelato'), shared('pears')],
    [
      [2, true],
      [6, false],
      [6, true],
    ],
  )
})

test('the food book names only foods and recipe lines that exist', () => {
  const foods = foodBook.parse(read('nutrition'))
  const used = new Set(recipes.flatMap((one) => one.ingredients.map(({ ingredientId }) => ingredientId)))
  const stand = new Set(Object.values(foods.instead).flatMap((one) => Object.values(one)))
  for (const id of Object.keys(foods.foods)) assert.ok(used.has(id) || stand.has(id), id)
  for (const id of [...foods.nothing, ...Object.keys(foods.adds)]) assert.ok(used.has(id), id)
  for (const [id, lines] of Object.entries(foods.discarded))
    for (const wanted of lines) assert.ok(recipe(id).ingredients.some((one) => one.id === wanted))
})

test('someone has looked at every ingredient for allergens', () => {
  const allergens = allergenBook.parse(read('allergens'))
  const known = [...Object.keys(allergens.foods), ...allergens.none]
  assert.equal(new Set(known).size, known.length, 'each stands in one place')
  const used = new Set(recipes.flatMap((one) => one.ingredients.map(({ ingredientId }) => ingredientId)))
  assert.deepEqual([...used].sort(), known.sort())
})

test('the notice leaves out nothing the recipe’s own list names', () => {
  // The list is written for reading. This says which word in it stands for which allergen.
  const words: [RegExp, Allergen][] = [
    [/\bsoy\b/i, 'soy'],
    [/wheat/i, 'wheat'],
    [/coconut/i, 'coconut'],
    [/\bmilk\b/i, 'milk'],
    [/\begg\b/i, 'egg'],
    [/peanut/i, 'peanut'],
    [/\b(?:almond|walnut|cashew|pistachio|hazelnut|tree nut)/i, 'nut'],
    [/\bfish\b/i, 'fish'],
    [/shrimp/i, 'shrimp'],
  ]
  const facts = new Facts()
  for (const one of recipes) {
    const { contains, may } = facts.of(one).allergens
    assert.equal(
      contains.filter((name) => may.includes(name)).length,
      0,
      'contains and may contain do not repeat',
    )
    for (const { en } of one.allergens)
      for (const [word, name] of words)
        if (word.test(en)) {
          assert.ok([...contains, ...may].includes(name), `${one.id}: ${en}`)
          if (!/^check\b/i.test(en)) assert.ok(contains.includes(name), `${one.id}: ${en}`)
        }
  }
})
