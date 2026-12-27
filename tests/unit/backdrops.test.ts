import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { z } from 'zod'
import { backdropLibrary } from '../../tools/backdrops.ts'

const read = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8'))
const scenes = z
  .record(z.string(), z.object({ things: z.array(z.object({ food: z.string() })) }))
  .parse(await read('content/backdrops/scenes.json'))
const shelves = z
  .record(z.string(), z.object({ of: z.string().optional() }))
  .parse(await read('content/shelves.json'))
const recipe = z.object({ ingredients: z.array(z.object({ ingredientId: z.string() })) })
/** Loose peppercorns are the same pepper as the bowl of it. */
const own = (food: string) => (food === 'peppercorns' ? 'pepper' : food)

test('only what a recipe asks for lies behind its dish, whichever meat was chosen', async () => {
  for (const [dish, { things }] of Object.entries(scenes)) {
    assert.ok(things.length >= 3 && things.length <= 5, dish)
    const versions = Object.entries(shelves).flatMap(([id, { of }]) => (of === dish ? [id] : []))
    for (const id of new Set([dish, ...versions])) {
      const { ingredients } = recipe.parse(await read(`content/recipes/${id}.json`))
      const used = new Set(ingredients.map(({ ingredientId }) => ingredientId))
      for (const { food } of things) assert.ok(used.has(own(food)), `${food} is not in ${id}`)
    }
  }
})
test('every version of a dish stands on the same picture', async () => {
  const behind = await backdropLibrary(
    'content/backdrops',
    async (file) => `/${file}`,
    () => 'stamp',
  )
  assert.deepEqual(behind('sinigang_beef'), behind('sinigang'))
  assert.equal(behind('halo'), undefined)
})
