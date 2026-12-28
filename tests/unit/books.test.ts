import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import {
  BOOKS,
  bookAt,
  bookPath,
  byRegion,
  EACH,
  inBook,
  nextRegion,
  regionAt,
} from '../../apps/mobile/menu/books.ts'
import { menus, records, shelved } from '../../tools/menu.ts'

const { known } = await records('content/menu')
const written = menus.parse(JSON.parse(await readFile('content/menu/menus.json', 'utf8')))
const { places, books, named } = shelved(known, written)
const dishes = Object.keys(known).map((id) => ({ id, places: places.get(id) ?? {} }))
const { regions } = books.europe
const parts = byRegion(dishes, 'europe', regions)

test('each region holds the dishes of its own countries, in the order of the book', () => {
  assert.equal(regions.length, 10)
  for (const [at, region] of regions.entries()) {
    const part = parts[at] ?? []
    const lands = [...region.called, ...region.with]
    assert.ok(part.length <= EACH, region.id)
    for (const { id, places } of part) {
      assert.ok(
        known[id]?.country.some((country) => lands.includes(country)),
        `${id} is not from ${region.id}`,
      )
      assert.equal(Math.ceil((places.europe ?? 0) / EACH), at + 1, id)
    }
  }
  // Everything in the book is in one region, and two dishes never share a place.
  const all = inBook(dishes, 'europe')
  assert.deepEqual(parts.flat(), all)
  assert.equal(new Set(all.map(({ places }) => places.europe)).size, all.length)
})
test('a region that is complete has a picture of its own dish', () => {
  for (const [at, { id, cover }] of regions.entries()) {
    const part = parts[at] ?? []
    if (part.length === EACH)
      assert.ok(
        part.some((dish) => dish.id === cover),
        id,
      )
  }
  assert.equal(new Set(regions.map(({ id }) => id)).size, regions.length)
  // No country is named under two pictures.
  const lands = regions.flatMap((one) => [...one.called, ...one.with])
  assert.equal(new Set(lands).size, lands.length)
})
test('the vegetarian menu keeps its order, and a dish can be on both', () => {
  assert.deepEqual(
    inBook(dishes, 'vegetarian').map(({ id }) => id),
    written.vegetarian.dishes,
  )
  assert.deepEqual(places.get('spanakopita'), {
    europe: 195,
    vegetarian: written.vegetarian.dishes.indexOf('spanakopita') + 1,
  })
  assert.deepEqual(places.get('pierogi_ruskie'), {
    europe: 131,
    vegetarian: written.vegetarian.dishes.indexOf('pierogi_ruskie') + 1,
  })
  assert.equal(places.get('laksa'), undefined)
  for (const book of BOOKS)
    for (const dish of books[book].cover) assert.ok(places.get(dish)?.[book], `${dish} in ${book}`)
  assert.ok(named.every((id) => known[id]))
})
test('the vegetarian menu is told apart by parts of the world, and its sweets stand together', () => {
  const { regions } = books.vegetarian
  const parts = byRegion(dishes, 'vegetarian', regions)
  assert.deepEqual(parts.flat(), inBook(dishes, 'vegetarian'))
  const lands = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
  for (const [at, { id, called, cover }] of regions.entries()) {
    const part = (parts[at] ?? []).map((dish) => dish.id)
    assert.ok(part.length >= 8, id)
    assert.ok(part.includes(cover), id)
    for (const land of called) assert.ok(lands.of(land), land)
    for (const dish of part) assert.equal(known[dish]?.type === 'dessert', id === 'sweets', dish)
  }
})
test('without a list of menus no dish is on one', () => {
  assert.equal(shelved(known, {}).places.size, 0)
})
test('the next region is the next one with a dish, round to the first', () => {
  assert.equal(nextRegion([[1], [1], []], 0), 1)
  assert.equal(nextRegion([[1], [], [1]], 0), 2)
  assert.equal(nextRegion([[1], [], [1]], 2), 0)
  assert.equal(nextRegion([[], [1], []], 2), 1)
  // Nothing else to offer.
  assert.equal(nextRegion([[1], [], []], 0), null)
  assert.equal(nextRegion([[], [], []], 1), null)
  assert.equal(nextRegion([], 0), null)
})
test('an address finds its menu and its region, and a wrong one opens the first', () => {
  assert.equal(bookPath('europe', 'greece'), '#/menu/europe/greece')
  assert.equal(bookPath('vegetarian'), '#/menu/vegetarian')
  assert.equal(regions[regionAt(regions, 'greece')]?.id, 'greece')
  for (const wrong of [undefined, '', 'atlantis', '__proto__'])
    assert.equal(regionAt(regions, wrong), 0, String(wrong))
  assert.equal(bookAt('europe'), 'europe')
  for (const wrong of [undefined, '', 'constructor']) assert.equal(bookAt(wrong), 'vegetarian')
})
