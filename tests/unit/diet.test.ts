import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { readDrafts } from '../../apps/api/drafts.ts'
import { answersFrom, clearFirst, lovedFirst } from '../../apps/mobile/diet/kept.ts'
import { standIn } from '../../apps/mobile/meats/family.ts'
import { foodCovers } from '../../apps/mobile/plan/food.ts'
import { shownWeek, withHidden } from '../../apps/mobile/week/shown.ts'
import type { AllergenBook } from '../../packages/domain/allergens.ts'
import { suitedTo, suits } from '../../packages/domain/diet.ts'
import type { Halal } from '../../packages/domain/halal.ts'
import { diets, records } from '../../tools/menu.ts'
import { shelfLibrary } from '../../tools/shelves.ts'

const ids = (await readdir('content/recipes')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
const shelves = await shelfLibrary('content/shelves.json', 'content/recipes', ids)
const suited = (diet: 'vegetarian' | 'halal') => ids.filter((id) => shelves[id]?.suits?.includes(diet)).sort()
const { known } = await records('content/menu')
const facts = diets.parse(JSON.parse(await readFile('content/menu/diet.json', 'utf8')))

test('only the recipes without meat, fish, shrimp or stock are vegetarian', () => {
  assert.deepEqual(suited('vegetarian'), ['aglio', 'gelato', 'halo', 'pears'])
})
test('of the four sinigangs, all but the one with pork can be halal', () => {
  const pork = ids.filter((id) => !shelves[id]?.suits?.includes('halal'))
  assert.deepEqual(pork, ['sinigang'])
})
test('what nobody has looked at suits neither, and always suits someone who eats anything', () => {
  const halal: Record<string, Halal> = { rice: 'fine', chicken: 'certified', patis: 'label', tofu: 'fine' }
  const allergens: AllergenBook = { foods: { patis: { contains: ['fish'] } }, none: ['rice', 'chicken'] }
  const books = { halal, allergens }
  assert.deepEqual(suitedTo(['rice'], books), ['vegetarian', 'halal'])
  assert.deepEqual(suitedTo(['rice', 'chicken'], books), ['halal'])
  assert.deepEqual(suitedTo(['rice', 'patis'], books), ['halal'])
  assert.deepEqual(suitedTo(['rice', 'tofu'], books), ['halal'], 'nobody looked for fish in tofu')
  assert.deepEqual(suitedTo(['rice', 'jelly'], books), [])
  assert.deepEqual(suitedTo([], books), [])
  assert.equal(suits(undefined, 'any'), true)
  assert.equal(suits(undefined, 'vegetarian'), false)
  assert.equal(suits(['halal'], 'halal'), true)
})
test('every dish without a recipe has been looked at, and its facts agree with what it is made of', () => {
  const written = new Set(readDrafts().map((draft) => draft.id))
  const waiting = Object.keys(known).filter((id) => !ids.includes(id))
  assert.deepEqual(Object.keys(facts).sort(), waiting.sort())
  for (const [id, { vegetarian, halal, contains, may }] of Object.entries(facts)) {
    const main = known[id]?.main ?? []
    if (main.some((food) => !['pasta', 'fruit'].includes(food)))
      assert.equal(vegetarian, false, `${id} is made of ${main}`)
    if (contains.some((name) => name === 'fish' || name === 'shrimp')) assert.equal(vegetarian, false, id)
    // A recipe says which bought food may hold some and asks the cook to read its label.
    if (!written.has(id) && may.some((name) => name === 'fish' || name === 'shrimp'))
      assert.notEqual(vegetarian, true, id)
    if (main.includes('pork')) assert.equal(halal, false, id)
    assert.ok(!contains.some((name) => may.includes(name)), `${id} says the same thing twice`)
  }
})

test('answers that cannot be read count as never given, and what is unknown in them is dropped', () => {
  for (const raw of [null, '', '{', '[]', '"any"', '{"eat":"pescatarian","countries":[]}'])
    assert.equal(answersFrom(raw), null, String(raw))
  assert.deepEqual(answersFrom('{"eat":"halal"}'), { eat: 'halal', countries: [] })
  assert.deepEqual(answersFrom('{"eat":"any","countries":["PH","ph",3,"PH","IT"]}'), {
    eat: 'any',
    countries: ['PH', 'IT'],
  })
})
test('loved countries come first and warned dishes last, each in the order they had', () => {
  const dishes = [
    ['a', 'IT'],
    ['b', 'PH'],
    ['c', 'IT'],
    ['d', 'PH'],
  ] as const
  const names = (list: readonly (readonly [string, string])[]) => list.map(([name]) => name).join('')
  assert.equal(names(lovedFirst(dishes, ['PH'], ([, from]) => [from])), 'bdac')
  assert.equal(names(lovedFirst(dishes, [], ([, from]) => [from])), 'abcd')
  assert.equal(names(clearFirst(dishes, ([name]) => name === 'a' || name === 'c')), 'bdac')
})
test('a dish that is not shown gives its place to its version with another meat, or to nothing', () => {
  const all = {
    sinigang: { main: ['pork'] },
    sinigang_beef: { main: ['beef'], of: 'sinigang' },
    adobo: { main: ['chicken'] },
  } as const
  const cards = [{ id: 'adobo' }, { id: 'sinigang_beef' }]
  const books = JSON.parse(JSON.stringify(all))
  assert.equal(standIn(cards, 'adobo', books)?.id, 'adobo')
  assert.equal(standIn(cards, 'sinigang', books)?.id, 'sinigang_beef')
  assert.equal(standIn([{ id: 'adobo' }], 'sinigang', books), null)
  assert.equal(standIn(cards, undefined, books), null)
})
test('a dish hidden from the week is kept, and gives way only to one that was put in its place', () => {
  const kept = { '2026-12-26': { breakfast: 'adobo', lunch: 'aglio' }, '2026-12-27': { dinner: 'tinola' } }
  const cards = [{ id: 'aglio' }, { id: 'pears' }]
  const seen = shownWeek(kept, cards)
  assert.deepEqual(seen, { '2026-12-26': { lunch: 'aglio' }, '2026-12-27': {} })
  // Nothing was changed: everything is still there when meat is eaten again.
  assert.deepEqual(withHidden(seen, kept, cards), kept)
  const next = { '2026-12-26': { breakfast: 'pears' }, '2026-12-27': {} }
  assert.deepEqual(withHidden(next, kept, cards), {
    '2026-12-26': { breakfast: 'pears' },
    '2026-12-27': { dinner: 'tinola' },
  })
})
test('a plan made for someone who eats anything is not shown to a vegetarian', () => {
  const now = { allergies: [], avoid: [] }
  assert.equal(foodCovers({ allergies: [], avoid: [] }, { ...now, diet: 'vegetarian' }), false)
  assert.equal(foodCovers({ allergies: [], avoid: [], diet: 'halal' }, { ...now, diet: 'vegetarian' }), false)
  assert.equal(
    foodCovers({ allergies: [], avoid: [], diet: 'vegetarian' }, { ...now, diet: 'vegetarian' }),
    true,
  )
  assert.equal(foodCovers({ allergies: [], avoid: [], diet: 'vegetarian' }, now), true)
})
