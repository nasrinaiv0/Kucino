import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { z } from 'zod'
import { Drafts, readDrafts } from '../../apps/api/drafts.ts'
import { soonValues } from '../../apps/mobile/menu/find.ts'
import { serveDraft } from '../../packages/calculation/scale.ts'
import { parseDraft } from '../../packages/domain/draft.ts'
import { diets, dishes } from '../../tools/menu.ts'

const json = (name: string): unknown => JSON.parse(readFileSync(`content/menu/${name}.json`, 'utf8'))
const drafts = readDrafts()
const { vegetarian } = z.object({ vegetarian: z.array(z.string()) }).parse(json('menus'))
const [known, eaten] = [dishes.parse(json('dishes')), diets.parse(json('diet'))]

test('every dish on The Vegetarian Table has a recipe, a country of its own and no meat', () => {
  assert.equal(vegetarian.length, 20)
  assert.deepEqual(drafts.map(({ id }) => id).sort(), [...vegetarian].sort())
  assert.equal(new Set(vegetarian.map((id) => known[id]?.country.join())).size, 20)
  for (const id of vegetarian) {
    assert.equal(eaten[id]?.vegetarian, true, id)
    assert(!eaten[id]?.contains.some((name) => name === 'fish' || name === 'shrimp'), id)
  }
})
test('a recipe names nothing that comes from an animal’s body', () => {
  // Said to warn about it ("no fish sauce", "without lard") is fine in a note, never as a food.
  const never =
    /\b(?:meat|beef|pork|bacon|ham|lard|chicken|fish|shrimp|anchov\w+|oyster sauce|gelatine?|dashi)\b/i
  for (const { id, parts } of drafts)
    for (const { food } of parts.flatMap(({ lines }) => lines))
      assert.doesNotMatch(food.en, never, `${id}: ${food.en}`)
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
  const [draft] = drafts
  assert(draft?.unsure)
  const served = JSON.stringify(serveDraft(draft, '4', 'en'))
  assert(!served.includes('unsure') && !served.includes('checked'))
})
test('a recipe that breaks a rule is refused', () => {
  const [draft] = drafts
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
