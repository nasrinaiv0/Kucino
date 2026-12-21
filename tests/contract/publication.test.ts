import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { lockMatches, type SceneLock } from '../../apps/api/bindings.ts'
import { Catalog } from '../../apps/api/catalog.ts'
import type { Packed } from '../../packages/contracts/scene.ts'

test('each checked-in publication binds to both levels, all source lines and only the approved recipe and model', () => {
  const catalog = new Catalog()
  const locks: Record<string, SceneLock> = JSON.parse(readFileSync('content/bindings.json', 'utf8'))
  const index: Record<string, Packed> = JSON.parse(readFileSync('build/library/index.json', 'utf8'))
  const soy = index['raw/soy']
  assert(soy)
  let total = 0
  for (const card of catalog.cards('reader')) {
    const { id, version } = card
    const recipe = catalog.recipe(id, version)
    assert(lockMatches(locks[id], recipe, index))
    assert(!lockMatches(locks[id], { ...recipe, version: `${version}1` }, index))
    assert(!lockMatches(locks[id], { ...recipe, ingredients: recipe.ingredients.slice(1) }, index))
    assert(!lockMatches(locks[id], recipe, { ...index, [`cooked/${id}`]: soy }))
    assert(!lockMatches(undefined, recipe, index))
    total += recipe.ingredients.length
    for (const tier of ['lite', 'full'] as const) {
      const scene = catalog.scene(id, version, tier, 'reader')
      assert(scene?.preview, id)
      assert.equal(scene.ingredients.length, recipe.ingredients.length)
      assert(scene.ingredients.every((b) => b.raw && b.thumb && b.cookedNodes.length))
      assert.deepEqual(
        scene.ingredients.map((b) => b.lineId),
        recipe.ingredients.map((l) => l.id),
      )
    }
  }
  assert.equal(total, 84)
})
