import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Catalog } from '../../apps/api/catalog.ts'
import { scaleRecipe } from '../../packages/calculation/scale.ts'
import type { Recipe } from '../../packages/contracts/recipe.ts'
import { parseRecipe } from '../../packages/domain/catalog.ts'

test('source Italian method, locale and exact amounts are independent of the visitor', () => {
  const catalog = new Catalog()
  const recipe = catalog.recipe('aglio')
  const serving = scaleRecipe(recipe, '1', 'it')
  assert.equal(recipe.country, 'IT')
  assert.equal(serving.lines[0]?.measurement, '80 g')
  assert.equal(serving.lines.find((l) => l.id === 'garlic')?.measurement, '½ spicchio')
  assert.match(recipe.steps.map((s) => s.instruction.it).join(' '), /peperoncino/i)
  for (const card of catalog.cards('guest')) {
    const lines = catalog.recipe(card.id, card.version).ingredients
    assert.deepEqual(
      card.ingredients.map(({ ingredientId, name }) => ({ ingredientId, name })),
      lines.map(({ ingredientId, name }) => ({ ingredientId, name })),
    )
    // Each also says which allergens it holds, and that is told apart from what it only may hold.
    for (const { held } of card.ingredients) {
      assert(held)
      assert(!held.may.some((name) => held.contains.includes(name)))
    }
    assert(card.title.it)
  }
  const soy = catalog
    .cards('guest')
    .find(({ id }) => id === 'adobo')
    ?.ingredients.find(({ ingredientId }) => ingredientId === 'soy')
  assert.deepEqual(soy?.held?.contains, ['soy', 'wheat'])
})
test('public-domain exceptions are pinned to specific editions and authors', () => {
  const data = JSON.parse(readFileSync('content/recipes/adobo.json', 'utf8')) as Recipe
  for (const url of [
    'https://www.gutenberg.org/ebooks/59047',
    'https://www.gutenberg.org/ebooks/41899',
    'https://www.gutenberg.org/ebooks/000',
  ]) {
    data.source.url = url
    data.version = 'gutenberg.59047.1'
    assert.throws(() => parseRecipe(data))
  }
})
