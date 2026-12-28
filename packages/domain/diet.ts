/**
 * What suits the way a person eats. A dish is let through only when everything in it is known
 * to suit: one that nobody has looked at is held back rather than shown to someone who asked
 * never to see it.
 */
import type { Allergen } from '../contracts/nutrition.ts'
import { type AllergenBook, allergensOf } from './allergens.ts'
import { type Halal, halalOf } from './halal.ts'

export const DIETS = ['any', 'vegetarian', 'halal'] as const
export type Diet = (typeof DIETS)[number]
/** The ways of eating that leave dishes out, and so the only ones a dish has to be marked for. */
export const STRICT = ['vegetarian', 'halal'] as const satisfies readonly Diet[]
export type Strict = (typeof STRICT)[number]
export const isDiet = (value: unknown): value is Diet => DIETS.some((diet) => diet === value)

/** Everything that comes from an animal's body is one of these in content/halal.json. */
const ANIMAL: readonly (Halal | undefined)[] = ['certified', 'never', undefined]
const SEA: readonly Allergen[] = ['fish', 'shrimp']
type Books = { halal: Record<string, Halal>; allergens: AllergenBook }

/** Which strict ways of eating a list of ingredients suits. */
export function suitedTo(ingredients: readonly string[], { halal, allergens }: Books): Strict[] {
  if (!ingredients.length) return []
  const land = ingredients.some((id) => ANIMAL.includes(halal[id]))
  const sea = allergensOf(ingredients, allergens).contains.some((name) => SEA.includes(name))
  const seen = ingredients.every((id) => allergens.foods[id] || allergens.none.includes(id))
  return [
    ...(!land && !sea && seen ? (['vegetarian'] as const) : []),
    ...(halalOf(ingredients, halal) ? (['halal'] as const) : []),
  ]
}
export const suits = (marked: readonly Strict[] | undefined, diet: Diet) =>
  diet === 'any' || (marked?.includes(diet) ?? false)
