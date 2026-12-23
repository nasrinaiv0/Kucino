import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import test from 'node:test'
import type { Shelving } from '../../apps/mobile/explore/facets.ts'
import { familyOf, gather, isMeat, MEATS, versionsOf } from '../../apps/mobile/meats/family.ts'
import { shelfLibrary } from '../../tools/shelves.ts'

const shelf = (main: Shelving['main'], of?: string): Shelving => ({
  type: 'soup',
  main,
  served: 'hot',
  special: false,
  level: null,
  of,
})
const all = {
  rice: shelf(['chicken']),
  stew: shelf(['pork']),
  stew_beef: shelf(['beef'], 'stew'),
  stew_lamb: shelf(['lamb'], 'stew'),
  cake: shelf(['fruit']),
}
const cards = Object.keys(all).map((id) => ({ id }))
const ids = (found: { id: string }[]) => found.map(({ id }) => id)

test('a dish with several meats is one card, in the place of the original', () => {
  assert.deepEqual(ids(gather(cards, null, all)), ['rice', 'stew', 'cake'])
  assert.deepEqual(ids(gather(cards, 'beef', all)), ['rice', 'stew_beef', 'cake'])
})
test('a meat the dish does not come in falls back to the original', () => {
  assert.deepEqual(ids(gather(cards, 'chicken', all)), ['rice', 'stew', 'cake'])
})
test('hiding pork still leaves the dish, cooked with something else', () => {
  const allowed = cards.filter(({ id }) => id !== 'stew')
  assert.deepEqual(ids(gather(allowed, null, all)), ['rice', 'stew_beef', 'cake'])
  assert.deepEqual(ids(gather(allowed, 'pork', all)), ['rice', 'stew_beef', 'cake'])
})
test('the choice of meat appears only where there is one', () => {
  assert.deepEqual(
    versionsOf(cards, 'stew_lamb', all).map(({ meat, card }) => [meat, card.id]),
    [
      ['pork', 'stew'],
      ['beef', 'stew_beef'],
      ['lamb', 'stew_lamb'],
    ],
  )
  assert.deepEqual(versionsOf(cards, 'rice', all), [])
  assert.equal(familyOf('unknown', all), 'unknown')
})
test('only known meats are read back from storage', () => {
  assert.deepEqual([isMeat('lamb'), isMeat('goat'), isMeat(null)], [true, false, false])
})
test('every published pork dish can be cooked with beef, chicken and lamb', async () => {
  const files = await readdir('content/recipes')
  const published = files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
  const shelves = await shelfLibrary('content/shelves.json', 'content/recipes', published)
  const dishes = published.map((id) => ({ id }))
  const pork = dishes.filter(({ id }) => shelves[id]?.main.includes('pork'))
  assert.ok(pork.length > 0)
  for (const { id } of pork)
    assert.deepEqual(
      versionsOf(dishes, id, shelves).map(({ meat }) => meat),
      [...MEATS],
    )
})
