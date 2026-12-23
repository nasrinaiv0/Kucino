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
  assert.equal(total, 129)
})

test('a same-version translation change cannot enter cards, detail or a session snapshot', () => {
  const original = new Catalog().recipe('adobo')
  const recipe = { ...original, safety: { ...original.safety, it: 'Changed safety statement' } }
  const catalog = new Catalog([recipe])
  assert.equal(catalog.allowed(recipe.id, recipe.version), false)
  assert.throws(() => catalog.recipe(recipe.id, recipe.version), { status: 404 })
  assert.deepEqual(catalog.cards('guest'), [])
})
test('the approved recipe and static still survive a missing model library', () => {
  const original = new Catalog().recipe('adobo')
  const catalog = new Catalog([original], 'build/library/unavailable.json')
  assert.deepEqual(catalog.recipe(original.id), original)
  assert.equal(catalog.scene(original.id, original.version, 'lite', 'guest'), null)
  const preview = catalog.cards('guest')[0]?.preview
  assert(preview)
  assert.equal(catalog.asset(preview.url, 'guest').preview?.length, preview.bytes)
  catalog.retire(original.id)
  assert.throws(() => catalog.asset(preview.url, 'guest'), { status: 404 })
})
