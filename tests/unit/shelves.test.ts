import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import test from 'node:test'
import { address, matches, readChoice, type Shelving, valuesOf } from '../../apps/mobile/explore/facets.ts'
import { shelfLibrary } from '../../tools/shelves.ts'

const soup: Shelving = { type: 'soup', main: ['pork'], served: 'hot', special: true, level: null }
const values = valuesOf({ id: 'a', country: 'PH' }, { a: soup })
const load = (ids: string[]) => shelfLibrary('content/shelves.json', 'content/recipes', ids)

test('every published recipe is shelved, and only those', async () => {
  const files = await readdir('content/recipes')
  const ids = files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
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
  const hash = '#/explore?type=soup,special&country=PH&served=hot'
  assert.equal(address('#/explore', readChoice(hash)), hash)
  assert.equal(address('#/explore', readChoice('#/explore?type=<script>&main=')), '#/explore')
})
