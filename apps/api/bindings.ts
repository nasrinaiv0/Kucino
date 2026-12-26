import type { Recipe } from '../../packages/contracts/recipe.ts'
import type { Packed } from '../../packages/contracts/scene.ts'
import { digest } from './media.ts'

type Entry = { source: string; image: string }
export type SceneLock = { version: string; recipe: string; dish: Entry; ingredients: Record<string, Entry> }

// The imported files and recipe text have independent lifecycles. Only an
// explicit, reviewable publication may bind a new data version to an old mesh.
export function textMatches(lock: SceneLock | undefined, recipe: Recipe) {
  return lock?.version === recipe.version && lock.recipe === digest(JSON.stringify(recipe))
}
export function lockMatches(lock: SceneLock | undefined, recipe: Recipe, index: Record<string, Packed>) {
  return (
    !!lock &&
    textMatches(lock, recipe) &&
    !!lock.dish?.source &&
    lock.dish.source === index[`cooked/${recipe.id}`]?.source
  )
}
export function approvedSources(
  locks: Record<string, SceneLock>,
  recipes: Iterable<Recipe>,
  assets: Record<string, Packed>,
  images: Record<string, { sha256: string; bytes: number }>,
) {
  const verified: typeof assets = {},
    previews: typeof images = {}
  for (const recipe of recipes) {
    const { id } = recipe
    const lock = locks[id]
    if (!lock || !textMatches(lock, recipe)) continue
    const still = images[id]
    if (still && lock.dish?.image === still.sha256) previews[id] = still
    if (!lockMatches(lock, recipe, assets)) continue
    if (
      recipe.ingredients.some(({ ingredientId: key }) => {
        const expected = lock.ingredients?.[key]
        const raw = assets[`raw/${key}`],
          image = images[`raw/${key}`]
        return (
          !expected ||
          !!(raw && expected.source !== raw.source) ||
          !!(image && expected.image !== image.sha256)
        )
      })
    )
      continue
    const dish = assets[`cooked/${id}`]
    if (!dish) continue
    verified[`cooked/${id}`] = dish
    for (const line of recipe.ingredients) {
      const key = `raw/${line.ingredientId}`
      const entry = lock.ingredients?.[line.ingredientId]
      const raw = assets[key],
        image = images[key]
      if (!raw || !entry || entry.source !== raw.source) continue
      verified[key] = raw
      if (image && entry.image === image.sha256) previews[key] = image
    }
  }
  return { verified, previews }
}
