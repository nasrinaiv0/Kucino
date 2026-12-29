import type { Health } from './health.ts'

/**
 * Foods that most often cause allergies and that a Kucino recipe can hold, the commonest first.
 * Two ids stand for more than they say, so that answers saved long ago keep working: `shrimp` is
 * all shellfish, and `wheat` is every cereal with gluten.
 */
export const ALLERGENS = [
  'milk',
  'egg',
  'fish',
  'shrimp',
  'peanut',
  'nut',
  'soy',
  'wheat',
  'sesame',
  'coconut',
  'celery',
  'mustard',
  'lupin',
  'sulphites',
] as const
export type Allergen = (typeof ALLERGENS)[number]
/** Energy in kcal, sodium in milligrams, everything else in grams. */
export const NUTRIENTS = [
  'energy',
  'protein',
  'carbs',
  'fat',
  'saturated',
  'fibre',
  'sugar',
  'sodium',
] as const
export type Nutrient = (typeof NUTRIENTS)[number]
export const MACROS = ['protein', 'carbs', 'fat'] as const
export type Macro = (typeof MACROS)[number]
/** What one serving holds, or one batch where nobody knows how many it feeds. An estimate. */
export type Nutrition = {
  amounts: Record<Nutrient, number>
  /** Of the energy, how much each macro brings, in percent. */
  shares: Record<Macro, number>
  /** Nutrients there is more of: something left out adds them, or the tables leave them blank. */
  atLeast: Nutrient[]
  /** How many servings one batch was divided into. Nothing where the amounts are for a batch. */
  servings: number | null
  /** True where the recipe does not say how many it feeds and Kucino estimated it. */
  estimated: boolean
  /** Recipe lines left out: no amount given, not in the food tables, or not eaten. */
  uncounted: string[]
  /** Recipe lines counted as a similar food, because the tables do not list theirs. */
  similar: string[]
  /** The food tables the numbers come from. */
  source: { title: string; url: string }
}
/** How much of the energy each macro is advised to bring, in percent, and who says so. For adults. */
export type Balance = {
  range: Record<Macro, { min: number; max: number }>
  source: { title: string; url: string }
}
/** What one adult serving holds, of one dish or of every dish of the day. An estimate. */
export type Macros = {
  /** In grams. */
  grams: Record<Macro, number>
  energy: number
  /** Of the energy, how much each macro brings, in percent. */
  shares: Record<Macro, number>
  /** `partly`: something could not be counted, so nobody can say whether it is balanced. */
  state: 'balanced' | 'off' | 'partly'
  /** Macros under and over the advised range. Nothing where the state is `partly`. */
  low: Macro[]
  high: Macro[]
  /** Macros there is more of than could be counted. */
  atLeast: Macro[]
}
/** What one ingredient holds of these foods, and what the one from some shops may hold. */
export type Held = { contains: Allergen[]; may: Allergen[] }
export type DishFacts = {
  /** How healthy it is. Null where too much of it could not be counted. Missing on an old card. */
  health?: Health | null
  allergens: Held
  nutrition: Nutrition | null
}
