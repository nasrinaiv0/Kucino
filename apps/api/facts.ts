import { existsSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import { type MenuBook, recipeHealth } from '../../packages/calculation/health.ts'
import { nutritionOf } from '../../packages/calculation/nutrition.ts'
import {
  ALLERGENS,
  type Allergen,
  type Balance,
  type DishFacts,
  NUTRIENTS,
} from '../../packages/contracts/nutrition.ts'
import type { Recipe } from '../../packages/contracts/recipe.ts'
import { allergensOf, mayHold } from '../../packages/domain/allergens.ts'
import { slug } from '../../packages/domain/catalog.ts'
import { type Diet, suitedTo, suits } from '../../packages/domain/diet.ts'
import { HALAL } from '../../packages/domain/halal.ts'

const value = z.number().nonnegative()
const maybe = value.nullable()
const listed = z.array(slug)
const named = z.strictObject({ title: z.string(), url: z.url({ protocol: /^https$/ }) })
const range = z
  .strictObject({ min: z.int().min(0), max: z.int().max(100) })
  .refine(({ min, max }) => min < max)
/** A food of the USDA table, and how a kitchen measures it. */
export const food = z.strictObject({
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
  produce: z.enum(['fresh', 'dried']).optional(),
  swells: z.number().min(1).optional(),
})
export const foodBook = z.strictObject({
  source: named,
  balance: z.strictObject({
    source: named,
    range: z.strictObject({ protein: range, carbs: range, fat: range }),
  }),
  nothing: listed,
  discarded: z.record(slug, listed),
  instead: z.record(slug, z.record(slug, slug)),
  adds: z.record(slug, z.array(z.enum(NUTRIENTS))),
  foods: z.record(slug, food),
})
const FOODS = 'content/menu/foods.json'
const share = z.number().min(0).max(1)
const decision = z.strictObject({
  food: z.string().optional(),
  keep: z.union([share, z.string()]).optional(),
  boiled: z.literal(true).optional(),
  grams: z.number().positive().optional(),
  shrinks: share.positive().optional(),
  as: slug.optional(),
  between: z.tuple([z.number().nonnegative(), z.number().positive()]).optional(),
  unknown: z.literal(true).optional(),
  why: z.string().optional(),
})
/** What the menu's recipes are counted with (packages/calculation/health.ts says what each part means). */
export const menuBook = z.strictObject({
  source: named,
  rule: named,
  rules: z.record(z.string(), z.number().nonnegative()),
  foods: z.record(slug, food),
  names: z.record(z.string(), z.record(slug, share.positive())),
  lines: z.record(slug, z.record(z.string().regex(/^(\*|\d+\.\d+)$/), decision)),
  priced: z.record(slug, z.record(z.string(), decision)),
})
export function readMenuBook(file = FOODS): MenuBook | null {
  return existsSync(file) ? menuBook.parse(JSON.parse(readFileSync(file, 'utf8'))) : null
}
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
  #foods = foodBook.parse(load('nutrition'))
  #allergens = allergenBook.parse(load('allergens'))
  #halal = z.record(slug, z.enum(HALAL)).parse(load('halal'))
  #sizes = sizes.parse(load('prices')).items
  #meals = meals.parse(load('meals'))
  #menu = readMenuBook()
  /** What "balanced" means, and who says so. */
  get balance(): Balance {
    return this.#foods.balance
  }
  /** What one ingredient has, or may have, that people are allergic to. */
  held(ingredient: string) {
    return allergensOf([ingredient], this.#allergens)
  }
  /** Whether these ingredients have, or may have, something a person is allergic to. */
  risks(ingredients: readonly string[], allergies: readonly Allergen[]) {
    return mayHold(ingredients, allergies, this.#allergens)
  }
  /** Whether everything in it is known to suit this way of eating (packages/domain/diet.ts). */
  suits(ingredients: readonly string[], diet: Diet) {
    return suits(suitedTo(ingredients, { halal: this.#halal, allergens: this.#allergens }), diet)
  }
  /** How healthy a priced recipe is, or why nobody can say. */
  health(recipe: Recipe) {
    const feeds = this.#meals[recipe.id]?.feeds ?? null
    return recipeHealth(recipe, this.#foods, this.#sizes, this.#menu, feeds)
  }
  of(recipe: Recipe): DishFacts {
    return {
      health: this.health(recipe).health,
      allergens: allergensOf(
        recipe.ingredients.map(({ ingredientId }) => ingredientId),
        this.#allergens,
      ),
      nutrition: nutritionOf(recipe, this.#foods, this.#sizes, this.#meals[recipe.id]?.feeds ?? null),
    }
  }
}
