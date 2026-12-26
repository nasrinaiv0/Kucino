import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Catalog } from '../../apps/api/catalog.ts'
import { readPortions } from '../../apps/mobile/portions.ts'
import { validPortions } from '../../packages/calculation/scale.ts'

const catalog = new Catalog()

test('typed servings become whole servings the server accepts', () => {
  assert.deepEqual(readPortions('4', 2), { value: '4', adjusted: false })
  assert.deepEqual(readPortions(' 6 servings', 2), { value: '6', adjusted: false })
  assert.deepEqual(readPortions('2.4', 2), { value: '2', adjusted: true })
  assert.deepEqual(readPortions('0', 2), { value: '1', adjusted: true })
  assert.deepEqual(readPortions('500', 2), { value: '24', adjusted: true })
})

test('typed batches become half batches the server accepts', () => {
  assert.deepEqual(readPortions('1.5', null), { value: '1.5', adjusted: false })
  assert.deepEqual(readPortions('1,5', null), { value: '1.5', adjusted: false })
  assert.deepEqual(readPortions('1½', null), { value: '1.5', adjusted: false })
  assert.deepEqual(readPortions('½', null), { value: '0.5', adjusted: false })
  assert.deepEqual(readPortions('1.3', null), { value: '1.5', adjusted: true })
  assert.deepEqual(readPortions('8.5', null), { value: '8', adjusted: true })
})

test('text without a usable number is rejected', () => {
  for (const text of ['', '  ', 'many', '-2', '1.2.3', '1e3', 'Infinity'])
    assert.equal(readPortions(text, 2), null)
})

test('every accepted value passes the server rule', () => {
  for (const servings of [2, null])
    for (let tenths = 0; tenths <= 300; tenths++) {
      const result = readPortions(String(tenths / 10), servings)
      const recipe = catalog.recipe(servings === null ? 'adobo' : 'aglio')
      assert.ok(result && validPortions(recipe, result.value), `${servings} ${tenths / 10}`)
    }
})
