import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { type FoodBook, nutritionOf } from '../../packages/calculation/nutrition.ts'
import { ALLERGENS, type DishFacts, NUTRIENTS } from '../../packages/contracts/nutrition.ts'
import type { Recipe } from '../../packages/contracts/recipe.ts'
import { allergensOf } from '../../packages/domain/allergens.ts'
import { slug } from '../../packages/domain/catalog.ts'

const value = z.number().nonnegative()
const maybe = value.nullable()
const listed = z.array(slug)
export const foodBook = z.strictObject({
  source: z.strictObject({ title: z.string(), url: z.url({ protocol: /^https$/ }) }),
  nothing: listed,
  discarded: z.record(slug, listed),
  instead: z.record(slug, z.record(slug, slug)),
  adds: z.record(slug, z.array(z.enum(NUTRIENTS))),
  foods: z.record(
    slug,
    z.strictObject({
      /** The food's number and name in the USDA table. */
      usda: z.string().regex(/^\d{5}$/),
      listed: z.string(),
      per100: z.strictObject({
        energy: value,
        protein: value,
        carbs: value,
        fat: value,
        saturated: maybe,
        fibre: maybe,
        sugar: maybe,
        sodium: value,
      }),
      edible: z.number().positive().max(1).optional(),
      density: z.number().positive().optional(),
      measures: z.record(z.string(), z.number().positive()).optional(),
      similar: z.literal(true).optional(),
    }),
  ),
})
const allergen = z.array(z.enum(ALLERGENS)).optional()
export const allergenBook = z.strictObject({
  foods: z.record(slug, z.strictObject({ contains: allergen, may: allergen })),
  none: listed,
})
const sizes = z.looseObject({
  items: z.record(slug, z.looseObject({ unit: z.string(), measures: z.record(z.string(), z.string()) })),
})
const meals = z.record(slug, z.looseObject({ feeds: z.int().positive().nullable() }))
const load = (name: string): unknown => JSON.parse(readFileSync(`content/${name}.json`, 'utf8'))

/** What a dish may set off, and an estimate of what a serving holds. Both follow the recipe alone. */
export class Facts {
  #foods: FoodBook = foodBook.parse(load('nutrition'))
  #allergens = allergenBook.parse(load('allergens'))
  #sizes = sizes.parse(load('prices')).items
  #meals = meals.parse(load('meals'))
  of(recipe: Recipe): DishFacts {
    return {
      allergens: allergensOf(
        recipe.ingredients.map(({ ingredientId }) => ingredientId),
        this.#allergens,
      ),
      nutrition: nutritionOf(recipe, this.#foods, this.#sizes, this.#meals[recipe.id]?.feeds ?? null),
    }
  }
}
