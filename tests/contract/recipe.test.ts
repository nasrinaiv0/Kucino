import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Recipe } from '../../packages/contracts/recipe.ts'
import { parseRecipe } from '../../packages/domain/catalog.ts'

function required<T>(value: T | null | undefined): T {
  assert(value != null)
  return value
}
function fixture(): Recipe {
  return JSON.parse(readFileSync('content/recipes/adobo.json', 'utf8'))
}
test('only source-bound, unique, complete recipes can enter the demo catalog', () => {
  const original = fixture()
  const good = parseRecipe(original)
  assert.equal(good.version, 'wikibooks.4630209.1')
  assert(Object.isFrozen(good.ingredients[0]))
  original.title.en = 'not the published copy'
  assert.equal(good.title.en, 'Chicken Adobo')
})
test('publication rejects mismatched attribution, hidden omissions, units or unsafe links', () => {
  for (const mutate of [
    (r: Recipe) => {
      r.source.url = 'https://en.wikibooks.org.invalid/?oldid=4630209'
    },
    (r: Recipe) => {
      r.version = 'wikibooks.9999.1'
    },
    (r: Recipe) => {
      r.safetyURL = 'http://www.foodsafety.gov/'
    },
    (r: Recipe) => {
      required(required(r.ingredients[0]).amount).max = '3'
    },
    (r: Recipe) => {
      required(required(r.ingredients[0]).amount).min = '1/0'
    },
    (r: Recipe) => {
      r.ingredients.push(required(r.ingredients[1]))
    },
    (r: Recipe) => {
      required(r.steps[0]).lines.push('unlisted')
    },
    (r: Recipe) => {
      required(r.ingredients[0]).ingredientId = '../escape'
    },
    (r: Recipe) => {
      Object.assign(required(r.ingredients[0]), { unit: 'forged' })
    },
    (r: Recipe) => {
      required(r.equipment[0]).fil = ''
    },
    (r: Recipe) => {
      r.servings = 0
    },
    (r: Recipe) => {
      required(r.ingredients[0]).name.en = '\u202espice'
    },
  ]) {
    const recipe = fixture()
    mutate(recipe)
    assert.throws(() => parseRecipe(recipe), mutate.toString())
  }
})
