import type { Recipe } from '../../packages/contracts/cooking.ts'
import { GROUPS } from '../../packages/domain/ask.ts'
import type { Nameable } from '../../packages/domain/words.ts'

export type Shelves = Record<string, { main: string[]; of?: string | undefined }>
/** Ingredients by name, allergens as recipes declare them, and everyday groups such as "meat". */
export function pantryOf(recipes: Recipe[], shelves: Shelves): Nameable[] {
  const names = new Map<string, Set<string>>()
  for (const { ingredients } of recipes)
    for (const { ingredientId, name } of ingredients) {
      const known = names.get(ingredientId) ?? new Set()
      for (const word of Object.values(name)) known.add(word)
      names.set(ingredientId, known)
    }
  const declared = new Map<string, Nameable>()
  for (const { id, allergens } of recipes)
    for (const allergen of allergens) {
      const entry = declared.get(allergen.en) ?? { ids: [], names: Object.values(allergen) }
      // A dish that declares it is left out as a whole.
      entry.ids.push(`dish_${id}`)
      declared.set(allergen.en, entry)
    }
  const groups = GROUPS.map(({ main = [], ids = [], words }) => ({
    ids: [
      ...ids,
      ...recipes
        .filter(({ id }) => shelves[id]?.main.some((kind) => main.includes(kind)))
        .map(({ id }) => `dish_${id}`),
    ],
    names: words,
  }))
  // The id is the plainest name there is: "rice", "oil", "soy".
  const single = [...names].map(([id, words]) => ({ ids: [id], names: [id.replace('_', ' '), ...words] }))
  const dishes = recipes.map(
    ({ id, title }): Nameable => ({ ids: [`dish_${id}`], names: Object.values(title), dish: true }),
  )
  return [...single, ...declared.values(), ...groups, ...dishes]
}
