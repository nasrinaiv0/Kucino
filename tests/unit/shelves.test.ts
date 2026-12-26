import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import test from 'node:test'
import {
  address,
  limits,
  matches,
  missingKinds,
  readChoice,
  type Shelving,
  TYPES,
  unsaid,
  valuesOf,
} from '../../apps/mobile/explore/facets.ts'
import { shelfLibrary } from '../../tools/shelves.ts'

const soup: Shelving = { type: 'soup', main: ['pork'], served: 'hot', special: true, level: null }
const values = valuesOf({ id: 'a', country: 'PH' }, { a: soup })
const load = (ids: string[]) => shelfLibrary('content/shelves.json', 'content/recipes', ids)
const published = async () =>
  (await readdir('content/recipes')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
/** A dish that takes this long, for the questions about time. */
const taking = (minutes: number | null) =>
  valuesOf({ id: 'a', country: 'IT' }, { a: { ...soup, minutes, meals: ['lunch'] } })

test('every published recipe is shelved, and only those', async () => {
  const ids = await published()
  assert.deepEqual(Object.keys(await load(ids)).sort(), ids.sort())
  await assert.rejects(load(ids.slice(1)), /not published/)
  await assert.rejects(load([...ids, 'stew']), /Not shelved: stew/)
})
test('choices widen within a group and narrow across groups', () => {
  assert.equal(matches(values, readChoice('#/explore')), true)
  assert.equal(matches(values, readChoice('#/explore?type=special')), true)
  assert.equal(matches(values, readChoice('#/explore?type=dessert,soup&country=PH')), true)
  assert.equal(matches(values, readChoice('#/explore?type=soup&country=IT')), false)
})
test('an unpublished difficulty is unknown, not a match', () => {
  assert.equal(matches(values, readChoice('#/explore?level=easy')), false)
})
test('filters survive a round trip through the address', () => {
  const hash = '#/explore?type=soup,special&country=PH&meal=lunch&time=30&served=hot'
  assert.equal(address('#/explore', readChoice(hash)), hash)
  assert.equal(address('#/explore', readChoice('#/explore?type=<script>&main=&time=1.5')), '#/explore')
})
test('a shelf carries the meals a dish suits and the time its recipe publishes', async () => {
  const all = await load(await published())
  assert.deepEqual(all.adobo?.meals, ['breakfast', 'lunch', 'dinner'])
  // A dessert is a snack, and claims no other meal.
  for (const id of ['halo', 'gelato', 'pears']) assert.deepEqual(all[id]?.meals, ['snack'], id)
  assert.equal(all.aglio?.minutes, 12)
  // A recipe that gives no times is unknown, never quick.
  assert.equal(all.adobo?.minutes, null)
})
test('a dish is found under every time limit it fits, and under none when the time is unknown', () => {
  assert.deepEqual(taking(12).time, ['15', '30', '60'])
  assert.deepEqual(taking(45).time, ['60'])
  assert.deepEqual(taking(240).time, [])
  assert.deepEqual(taking(null).time, [])
  assert.equal(matches(taking(null), readChoice('#/explore?time=60')), false)
  assert.equal(matches(taking(45), readChoice('#/explore?time=60&meal=lunch')), true)
  assert.equal(matches(taking(45), readChoice('#/explore?time=60&meal=breakfast')), false)
})
test('a longer time limit is offered only when it finds more dishes', () => {
  assert.deepEqual(limits([taking(12), taking(null)]), ['15'])
  assert.deepEqual(limits([taking(12), taking(20), taking(50)]), ['15', '30', '60'])
  assert.deepEqual(limits([taking(50), taking(55)]), ['60'])
  assert.deepEqual(limits([taking(null)]), [])
})
test('dishes that do not say are counted, so a filter can admit what it leaves out', () => {
  assert.equal(unsaid([taking(12), taking(null), taking(null)], 'time'), 2)
  assert.equal(unsaid([values], 'level'), 1)
  assert.equal(unsaid([values], 'country'), 0)
})
test('kinds of dish with no recipe are named apart, never offered', async () => {
  const all = await load(await published())
  const found = Object.keys(all).map((id) => valuesOf({ id, country: 'PH' }, all))
  const missing = missingKinds(found)
  assert.deepEqual(missing, ['salad', 'bread', 'pastry', 'drink'])
  // Halo-halo is a dessert, yet Meal finds it under Snacks, so nothing says that there are none.
  assert.ok(found.some(({ type, meal }) => meal.includes('snack') && !type.includes('snack')))
  // Every kind is either on a shelf, or offered as a meal, or in the list of what is still to come.
  for (const kind of TYPES)
    assert.notEqual(
      missing.includes(kind),
      found.some(({ type, meal }) => type.includes(kind) || meal.includes(kind)),
    )
})
