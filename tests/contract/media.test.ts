import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Media, verifyBindings } from '../../apps/api/media.ts'
import type { Packed } from '../../packages/contracts/scene.ts'
import { parseRecipe } from '../../packages/domain/catalog.ts'

const dish = parseRecipe(JSON.parse(readFileSync('content/recipes/adobo.json', 'utf8')))
const files: Record<string, Packed> = JSON.parse(readFileSync('build/library/index.json', 'utf8'))

test('scene covers every version line without embedding editable label or quantity data', () => {
  const service = new Media(files)
  const scene = service.scene(dish, 'full', 'owner')
  assert(scene)
  assert.equal(scene.ingredients.length, 8)
  assert.deepEqual(
    scene.ingredients.map((i) => i.ingredientId),
    dish.ingredients.map((i) => i.ingredientId),
  )
  assert(!JSON.stringify(scene).includes('"amount"'))
  assert(!JSON.stringify(scene).includes('"measurement"'))
  assert(!JSON.stringify(scene).includes('"prep"'))
  assert(scene.ingredients.every((i) => i.raw && i.cookedNodes.length))
  assert.throws(() => verifyBindings({ ...scene, ingredients: scene.ingredients.slice(1) }, dish))
  assert.throws(() => verifyBindings({ ...scene, recipeVersion: 'wikibooks.4630209.2' }, dish))
  assert.throws(() =>
    verifyBindings(
      { ...scene, finished: { ...scene.finished, url: 'https://invalid.example.com/test.glb' } },
      dish,
    ),
  )
  const raw = { ...files }
  delete raw['raw/soy']
  const partial = new Media(raw).scene(dish, 'lite', 'owner')
  assert(partial)
  assert.equal(partial.ingredients[2]?.raw, null)
  assert.notEqual(partial.assetVersion, scene.assetVersion)
})
test('signed model links are tied to user, file, version, lifetime and online entitlement', () => {
  let clock = 100
  let access = true
  const media = new Media(
    files,
    () => ({ restricted: true, expiresAt: 90000, allowed: access }),
    () => clock,
  )
  const scene = media.scene(dish, 'lite', 'a')
  assert(scene)
  const url = scene.finished.url
  assert.equal(media.resolve(url, 'a')?.file.sha256, scene.finished.sha256)
  assert.equal(media.resolve(url, 'b'), null)
  assert.equal(media.resolve(url.split('?')[0] ?? '', 'a'), null)
  assert.equal(media.resolve(url.replace(dish.version, 'wikibooks.1.1'), 'a'), null)
  assert.equal(
    media.resolve(url.replace(scene.finished.sha256, scene.ingredients[0]?.raw?.sha256 ?? ''), 'a'),
    null,
  )
  access = false
  assert.equal(media.resolve(url, 'a'), null)
  assert.equal(media.scene(dish, 'full', 'a'), null)
  access = true
  clock += 61000
  assert.equal(media.resolve(url, 'a'), null)
  assert(media.scene(dish, 'lite', 'a'))
  clock += 30000
  assert.equal(media.scene(dish, 'lite', 'a'), null)
})
test('revoking a public asset prevents new fetches and changing recipes invalidates URLs', () => {
  const media = new Media(files)
  const scene = media.scene(dish, 'full', 'owner')
  assert(scene)
  assert(media.resolve(scene.finished.url, 'guest'))
  assert(!media.resolve(`${scene.finished.url}?extra=1`, 'guest'))
  media.revoke(dish.id, dish.version)
  assert(!media.resolve(scene.finished.url, 'owner'))
  assert.equal(media.scene(dish, 'lite', 'guest'), null)
})
