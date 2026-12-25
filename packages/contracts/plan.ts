import type { Local, Locale } from './cooking.ts'

export const MEALS = ['breakfast', 'lunch', 'dinner'] as const
export type Meal = (typeof MEALS)[number]
/** Whole centavos, so sums stay exact. */
export type Money = { amount_minor: number; currency: 'PHP' }
/** `unsure`: the budget covers every price known, and some are not known. */
export type Fit = 'fits' | 'unsure' | 'over'
export type PlanRequest = {
  /** Nothing while the first message, which may name it, is still to be read. */
  budget: Money | null
  adults: number
  kids: number
  meal: Meal | 'auto'
  /** A country code, `any`, or `auto` for the country the device is set to. */
  origin: string
  /** Where the device says it is, from its time zone. Never a location reading. */
  place: string | null
  /** The hour on the device's clock, for choosing a meal. */
  hour: number
  locale: Locale
  /** Ingredients, and whole dishes as `dish_<id>`, to leave out. */
  avoid: string[]
  /** Ingredients already in the kitchen, which cost nothing. Left out, the usual few are assumed. */
  home?: string[] | undefined
  /** What this person pays, in centavos, for the size the price list uses. */
  prices: Record<string, number>
  /** The version wanted of a dish that comes with several meats. */
  meat: string | null
  /** Dishes already chosen for the day, for one shared shopping list. */
  menu: Partial<Record<Meal, string>>
  sort: 'value' | 'cheapest'
  /** What the person typed, if anything. */
  text?: string | undefined
}
/** Words a person used, and the ingredients or dishes they stand for. */
export type Named = { word: string; ids: string[] }
/** What was read in a typed message. Everything else in the request stays as it was. */
export type Understood = {
  budget?: number
  adults?: number
  kids?: number
  meal?: Meal | 'auto'
  /** They asked for the whole day rather than one meal. */
  day?: boolean
  origin?: string
  avoid?: Named[]
  home?: Named[]
  /** An allergy was mentioned, so the reply must say what Kucino cannot promise. */
  allergy?: boolean
  /** A religious or certified diet was named. Kucino can leave things out, not certify. */
  uncertified?: boolean
  /** Things to leave out that match nothing in the collection. */
  unknown?: string[]
  cheaper?: boolean
  next?: boolean
}
export type Source = { title: string; date: string; url: string }
export type Grocery = {
  ingredientId: string
  name: Local
  /** As the recipe measures it, once for each line that uses it. */
  needs: string[]
  /** What to buy: so many of a size, and the size its price is quoted `per`. Nothing for what is free. */
  buy: { count: number; size: number; unit: string; per: number } | null
  /** The price used, for `size` of the unit. Nothing where none is known: it is never guessed. */
  price: { amount_minor: number; size: number } | null
  cost_minor: number | null
  home: boolean
  /** A key of the plan's sources, or `own` for a price this person typed. */
  source: string | null
}
export type Basket = {
  groceries: Grocery[]
  /** What the shop charges for the prices known: whole packs. */
  total_minor: number
  /** The part of that the cooking uses up. The rest stays in the kitchen. */
  used_minor: number
  /** How many things to buy have no price. */
  unpriced: number
  /** Below zero when the budget does not reach. */
  left_minor: number
  fits: Fit
}
/** One meal of the day, and what it would add to the shopping. */
export type Course = {
  meal: Meal
  recipeId: string | null
  added_minor: number
  left_minor: number
  fits: Fit
}
export type Serving = {
  recipeId: string
  version: string
  /** For the recipe page: servings, or batches where a recipe states none. */
  portions: string
  /** How many adult portions that makes. */
  makes: number
  /** True where the recipe does not say how many it feeds and Kucino estimated it. */
  guessed: boolean
}
export type Dish = Serving & Basket & { day: Course[] }
export type Menu = Basket & { courses: (Serving & { meal: Meal })[] }
export type Plan = {
  request: Omit<PlanRequest, 'text' | 'place' | 'hour' | 'home'> & { home: string[] }
  /** What `auto` turned into. */
  meal: Meal
  origin: string
  /** Adult portions needed. A child counts as half. */
  eaters: number
  dishes: Dish[]
  menu: Menu | null
  understood: Understood | null
  /** An allergy was mentioned that could not be placed, so nothing is suggested yet. */
  unclear: boolean
  /** Who read the typed message: fixed rules in the app, or a language model. */
  reader: 'rules' | 'model'
  sources: Record<string, Source>
  area: Local
}
