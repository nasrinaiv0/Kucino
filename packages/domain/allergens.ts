import { ALLERGENS, type Allergen, type DishFacts } from '../contracts/nutrition.ts'

export type AllergenBook = {
  foods: Record<string, { contains?: readonly Allergen[] | undefined; may?: readonly Allergen[] | undefined }>
  /** Ingredients that were looked at and hold none of the foods on the list. */
  none: readonly string[]
}
/** What a dish contains, and what a bought ingredient in it may also contain. */
export function allergensOf(ingredients: readonly string[], book: AllergenBook): DishFacts['allergens'] {
  const named = (kind: 'contains' | 'may') =>
    new Set(ingredients.flatMap((id) => [...(book.foods[id]?.[kind] ?? [])]))
  const contains = named('contains')
  const may = named('may')
  return {
    contains: ALLERGENS.filter((name) => contains.has(name)),
    may: ALLERGENS.filter((name) => may.has(name) && !contains.has(name)),
  }
}
