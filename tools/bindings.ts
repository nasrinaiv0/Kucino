import { readFileSync, writeFileSync } from 'node:fs'
import type { SceneLock } from '../apps/api/bindings.ts'
import { Catalog } from '../apps/api/catalog.ts'
import { digest, librarySchema } from '../apps/api/media.ts'

// This explicit command writes a review candidate, never part of a normal build.
const catalog = new Catalog()
const index = librarySchema.parse(JSON.parse(readFileSync('build/library/index.json', 'utf8')))
const locks: Record<string, SceneLock> = {}
function asset(key: string, preview: string) {
  const file = index[key]
  if (!file || file.source !== digest(readFileSync(`content/${key}.glb`))) throw Error(`Rebuild ${key}`)
  return { source: file.source, image: digest(readFileSync(`content/previews/${preview}.webp`)) }
}
for (const { id, version } of catalog.cards('guest')) {
  const recipe = catalog.recipe(id, version)
  locks[id] = {
    version,
    recipe: digest(JSON.stringify(recipe)),
    dish: asset(`cooked/${id}`, id),
    ingredients: Object.fromEntries(
      recipe.ingredients.map(({ ingredientId: key }) => [key, asset(`raw/${key}`, `raw_${key}`)]),
    ),
  }
}
writeFileSync('build/bindings.candidate.json', `${JSON.stringify(locks, null, 2)}\n`)
console.log(
  'Review build/bindings.candidate.json against content/bindings.json, recipe changes and runtime captures.',
)
