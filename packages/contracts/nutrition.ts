/** Foods that most often cause allergies and that a Kucino recipe can hold. */
export const ALLERGENS = ['milk', 'egg', 'fish', 'shrimp', 'peanut', 'soy', 'wheat', 'coconut'] as const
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
export type Macro = 'protein' | 'carbs' | 'fat'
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
export type DishFacts = {
  allergens: { contains: Allergen[]; may: Allergen[] }
  nutrition: Nutrition | null
}
