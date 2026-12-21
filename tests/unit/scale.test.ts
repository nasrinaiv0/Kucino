import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { rational, scaleRecipe, validPortions } from '../../packages/calculation/scale.ts'
import type { Recipe } from '../../packages/contracts/recipe.ts'

const dish: Recipe = JSON.parse(readFileSync('content/recipes/adobo.json', 'utf8'))
test('servings scale from the version yield while batches scale ranges and preserve unmeasured lines', () => {
  const scaled = scaleRecipe(dish, '1.5', 'en')
  assert.equal(scaled.lines[0]?.measurement, '9–12 pieces')
  assert.equal(scaled.lines[1]?.measurement, '120 ml')
  assert.equal(scaled.lines.find((x) => x.ingredientId === 'pepper')?.measurement, '¾ tsp')
  assert.equal(scaled.lines.find((x) => x.ingredientId === 'oil')?.scaled, null)
  assert.equal(scaled.lines.find((x) => x.ingredientId === 'rice')?.measurement, 'As needed')
  assert.equal(dish.ingredients[0]?.amount?.min, '6')
  const fixture = { ...dish, servings: 3 }
  const changed = scaleRecipe(fixture, '2', 'fil')
  assert.equal(changed.lines[1]?.scaled?.min, '160/3')
  assert.equal(changed.lines[2]?.measurement, '40 ml')
  assert.equal(changed.lines[3]?.label, dish.ingredients[3]?.name.fil)
  assert.equal(changed.lines[3]?.scaled?.min, '8/3')
})
test('portion limits depend on declared yield and never accept JS numeric syntax', () => {
  for (const v of ['0', '-1', '1.00', '1e0', 'NaN', ' 1', '01', '9', '0.1', '1/2', '5.25', '1\n']) {
    assert.equal(validPortions(dish, v), false, v)
    assert.throws(() => scaleRecipe(dish, v, 'en'), RangeError)
  }
  assert(validPortions(dish, '0.5'))
  assert(validPortions(dish, '8'))
  assert(validPortions({ ...dish, servings: 6 }, '24'))
  assert(!validPortions({ ...dish, servings: 6 }, '2.5'))
})
test('rational quantities stay exact and bounded at input', () => {
  assert.deepEqual(rational('0.125'), [1n, 8n])
  assert.deepEqual(rational('12/18'), [2n, 3n])
  assert.deepEqual(rational('1.333333'), [1333333n, 1000000n])
  for (const v of ['1/0', '-1', '1.', '', '00', '2e5', '0/0', '1 /2', '9'.repeat(200)])
    assert.throws(() => rational(v), RangeError)
})
test('use singular units for fractions up to one and preserve optional ingredient indication outside the label', () => {
  assert(dish.ingredients[0])
  const scaled = scaleRecipe(
    { ...dish, ingredients: [{ ...dish.ingredients[0], amount: { min: '1', unit: 'cup' } }] },
    '0.5',
    'en',
  )
  assert.equal(scaled.lines[0]?.measurement, '½ cup')
})
