import type { Diet } from '../domain/diet.ts'
import type { Local, Locale } from './cooking.ts'
import type { Allergen, Balance, Macros } from './nutrition.ts'

/** The meals of a day. A snack comes beside them, only for whoever asks for one. */
export const DAILY = ['breakfast', 'lunch', 'dinner'] as const
export const MEALS = [...DAILY, 'snack'] as const
export type Meal = (typeof MEALS)[number]
/** The most days one request may plan. */
export const WEEK = 7
/** The dishes chosen for one day. */
export type DayMenu = Partial<Record<Meal, string>>
/** Whole centavos, so sums stay exact. */
export type Money = { amount_minor: number; currency: 'PHP' }
/** `unsure`: the budget covers every price known, and some are not known. */
export type Fit = 'fits' | 'unsure' | 'over'
/** What comes first: the best fit, the lowest till, or the dish most of which is already at home. */
export const SORTS = ['value', 'cheapest', 'home'] as const
export type Sort = (typeof SORTS)[number]
/** Companies whose language model may read a typed message, once the owner and the person agree. */
export const PROVIDERS = ['anthropic'] as const
export type Provider = (typeof PROVIDERS)[number]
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
  /** What someone at the table is allergic to. A dish that has it, or may have it, is left out. */
  allergies: Allergen[]
  /** How everyone at the table eats. A dish that does not suit is never named. Left out: anything. */
  diet?: Diet | undefined
  /** Favourite foods, by their id in the list of foods. Dishes with one come first. */
  like: string[]
  /** Put dishes, and days, whose macros lie in the advised ranges first. */
  balance: boolean
  /** Ingredients already in the kitchen, which cost nothing. Left out, the usual few are assumed. */
  home?: string[] | undefined
  /** What this person pays, in centavos, for the size the price list uses. */
  prices: Record<string, number>
  /** The version wanted of a dish that comes with several meats. */
  meat: string | null
  /** Dishes already chosen for the day, for one shared shopping list. */
  menu: DayMenu
  sort: Sort
  /** What the person typed, if anything. */
  text?: string | undefined
  /** The person agreed that this company's model may read `text`. Without it the fixed rules do. */
  allow?: Provider | undefined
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
  /** They asked for a whole week. */
  week?: boolean
  origin?: string
  avoid?: Named[]
  /** Allergens named as an allergy. */
  allergens?: Allergen[]
  /** Favourite foods. Their ids are those of the list of foods. */
  like?: Named[]
  /** Favourites that no dish in the collection has. */
  missing?: string[]
  /** They asked for balanced macros, or for no more of it. */
  balance?: boolean
  home?: Named[]
  /** An allergy was mentioned, so the reply must say what Kucino cannot promise. */
  allergy?: boolean
  /** A religious or certified diet was named. Kucino can leave things out, not certify. */
  uncertified?: boolean
  /** Things to leave out that match nothing in the collection. */
  unknown?: string[]
  cheaper?: boolean
  next?: boolean
  /** They asked to cook from what is at home, without saying what that is. */
  stock?: boolean
  /** They asked to feed one more than before. Never a count: the server adds the one. */
  more?: 'adult' | 'child'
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
  /** Of the things this cooking takes from a shop, how many are already at home. */
  stocked: { have: number; of: number }
}
/** One of the three meals of the day, and what it would add to the shopping. */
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
export type Dish = Serving &
  Basket & {
    day: Course[]
    /** The person's favourites that are in it. */
    liked: string[]
    /** For one adult serving. Nothing where there are no numbers for one. */
    macros: Macros | null
  }
export type Menu = Basket & {
  /** For one adult, a serving of every dish of the day. */
  macros: Macros | null
  courses: (Serving & { meal: Meal })[]
  /** What the same dishes cost at the till when each is shopped for by itself. */
  apart_minor: number
  /** What one shop for all of them saves against that. Never below zero. */
  saved_minor: number
  /** The ingredients that saving comes from: several dishes use them, so fewer packs are bought. */
  shared: Local[]
}
/**
 * A next step Kucino offers under its answer, and the part of the request it changes. Only
 * steps that would change this plan are offered. Taking one sends no typed text.
 */
export type Suggestion =
  | { kind: 'budget'; change: { budget: Money } }
  | { kind: 'day'; change: { menu: PlanRequest['menu'] } }
  | { kind: 'cheaper' | 'home' | 'value'; change: { sort: Sort } }
  | { kind: 'without'; food: string; change: { avoid: string[] } }
  | { kind: 'more'; change: { adults: number } }
export type Plan = {
  request: Omit<PlanRequest, 'text' | 'allow' | 'place' | 'hour' | 'home'> & { home: string[] }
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
  /** How many dishes for this meal the allergies took out. */
  leftOut: number
  /** What "balanced" means here, and who says so. */
  balance: Balance
  /** At most four next steps, the most useful first. */
  suggestions: Suggestion[]
  /** Who read the typed message: fixed rules in the app, or a language model. */
  reader: 'rules' | 'model'
  /**
   * Only where the owner has switched a language model on: who runs it, and so who receives a
   * typed line once the person agrees. `failed`: it was asked to read this message and gave no
   * usable answer, so the fixed rules read it. The line had been sent all the same.
   */
  model?: { provider: Provider; failed: boolean }
  sources: Record<string, Source>
  area: Local
}

/** Up to seven days, by their order. No date is sent: a week is only what is eaten on which day of it. */
export type WeekRequest = Pick<
  PlanRequest,
  | 'budget'
  | 'adults'
  | 'kids'
  | 'origin'
  | 'locale'
  | 'avoid'
  | 'allergies'
  | 'diet'
  | 'like'
  | 'balance'
  | 'home'
  | 'prices'
  | 'meat'
> & {
  /** What is chosen already, day by day from the first. Never changed. */
  days: DayMenu[]
  /** Meals to choose a dish for on every day that has none. Empty: only price what is chosen. */
  fill: Meal[]
}
/** One shop for the whole week, set beside a budget only where one was named. */
export type Shop = Omit<Basket, 'left_minor' | 'fits'> & { left_minor: number | null; fits: Fit | null }
/** `gone`: no longer in the collection. `people`: it cannot be cooked for that many. */
export type Unsuited = {
  day: number
  meal: Meal
  recipeId: string
  why: 'allergy' | 'avoid' | 'gone' | 'people'
}
/** A week by the order of its days. The server is never told a date, and never answers with one. */
export type Week = {
  /** What the shop was worked out for, so an answer kept on the device can be told from another week's. */
  request: Pick<
    WeekRequest,
    'budget' | 'adults' | 'kids' | 'origin' | 'avoid' | 'allergies' | 'diet' | 'prices' | 'days'
  > & { home: string[] }
  days: Partial<Record<Meal, Serving>>[]
  /** Chosen dishes that are not cooked, and why. They are in no total. */
  unsuited: Unsuited[]
  /** Meals asked for that no dish was found for. */
  open: number
  shop: Shop | null
  /**
   * The smallest budget in whole tens of pesos that covers the week, where the one named does not.
   * Nothing without a budget, without a dish, or where it would be more than the planner takes.
   */
  raise: Money | null
  /** Adult portions needed at each meal. A child counts as half. */
  eaters: number
  sources: Record<string, Source>
  area: Local
}
