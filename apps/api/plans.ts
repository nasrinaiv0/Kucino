import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { type Candidate, costed, halves, menuOf, ranked } from '../../packages/calculation/plan.ts'
import type { Recipe } from '../../packages/contracts/cooking.ts'
import {
  type Dish,
  MEALS,
  type Meal,
  type Plan,
  type PlanRequest,
  PROVIDERS,
  SORTS,
  type Understood,
} from '../../packages/contracts/plan.ts'
import { type Nameable, naming } from '../../packages/domain/ask.ts'
import { slug } from '../../packages/domain/catalog.ts'
import { dayOf, nextSteps } from './follow.ts'
import { pantryOf } from './pantry.ts'
import { type Reader, readerFor, reading } from './reader.ts'
import { StoreError } from './store.ts'

/** ₱20 to ₱100,000. */
export const BUDGET = { min: 2000, max: 10_000_000 }
export const PEOPLE = 12
const LISTED = 200
const people = z.int().min(0).max(PEOPLE)
const country = z.string().regex(/^[A-Z]{2}$/)
const request = z
  .strictObject({
    budget: z
      .strictObject({
        amount_minor: z.int().min(BUDGET.min).max(BUDGET.max),
        currency: z.literal('PHP'),
      })
      .nullable(),
    adults: people,
    kids: people,
    meal: z.enum(['auto', ...MEALS]),
    origin: z.union([z.enum(['auto', 'any']), country]),
    place: country.nullable(),
    hour: z.int().min(0).max(23),
    locale: z.enum(['en', 'fil', 'it']),
    avoid: z.array(slug).max(LISTED),
    home: z.array(slug).max(LISTED).optional(),
    prices: z.record(slug, z.int().min(0).max(BUDGET.max)),
    meat: slug.nullable(),
    menu: z.partialRecord(z.enum(MEALS), slug),
    sort: z.enum(SORTS),
    text: z.string().trim().max(300).optional(),
    allow: z.enum(PROVIDERS).optional(),
  })
  .refine(({ adults, kids }) => adults + kids > 0)
  .refine(({ prices }) => Object.keys(prices).length <= LISTED)

const amount = z.string().regex(/^\d+(?:\.\d+)?$/)
const local = z.strictObject({ en: z.string(), fil: z.string(), it: z.string() })
const book = z.strictObject({
  currency: z.literal('PHP'),
  country,
  area: local,
  free: z.array(slug),
  home: z.array(slug),
  sources: z.record(
    slug,
    z.strictObject({ title: z.string(), date: z.iso.date(), url: z.url({ protocol: /^https$/ }) }),
  ),
  items: z.record(
    slug,
    z.strictObject({
      price_minor: z.int().positive().nullable(),
      size: z.int().positive(),
      unit: z.enum(['g', 'ml', 'piece', 'bundle', 'pack']),
      step: z.int().positive(),
      source: slug.nullable(),
      measures: z.record(z.string(), amount),
      person: amount.optional(),
    }),
  ),
})
const servings = z.record(
  slug,
  z.strictObject({ meals: z.array(z.enum(MEALS)).min(1), feeds: z.int().positive().nullable() }),
)
const shelving = z.record(z.string(), z.looseObject({ main: z.array(z.string()), of: z.string().optional() }))
const load = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))

/** The meal most people are about to cook at this hour. */
export function mealAt(hour: number): Meal {
  if (hour >= 21 || hour < 10) return 'breakfast'
  return hour < 14 ? 'lunch' : 'dinner'
}
/** A new value only where the message gave one, kept inside what the planner accepts. */
const within = (value: number | undefined, old: number, { min, max }: { min: number; max: number }) =>
  value === undefined ? old : Math.min(max, Math.max(min, value))
const merged = (old: string[], named: Understood['avoid']) =>
  [...new Set([...old, ...(named ?? []).flatMap(({ ids }) => ids)])].slice(0, LISTED)
/** The foods a dish is built around that people most often leave out as a kind. */
const KINDS = ['pork', 'beef', 'chicken', 'lamb', 'seafood']

export class Planner {
  readonly prices = book.parse(load('content/prices.json'))
  #servings = servings.parse(load('content/meals.json'))
  #shelves = shelving.parse(load('content/shelves.json'))
  #recipes: () => Recipe[]
  #reader: Reader
  /** The reader is the fixed rules unless the owner's environment switches a model on. */
  constructor(recipes: () => Recipe[], reader: Reader = readerFor(process.env)) {
    this.#recipes = recipes
    this.#reader = reader
    for (const [id, { source, price_minor }] of Object.entries(this.prices.items))
      if (price_minor === null ? source : !source || !this.prices.sources[source])
        throw new Error(`The price of ${id} needs a source, and only a price may have one`)
  }
  /** One version of each dish: the meat wanted if it may be used, else the first that may. */
  #pick(recipes: Recipe[], meat: string | null) {
    const families = new Map<string, Recipe[]>()
    for (const recipe of recipes) {
      const family = this.#shelves[recipe.id]?.of ?? recipe.id
      families.set(family, [...(families.get(family) ?? []), recipe])
    }
    return [...families.values()].flatMap((versions) => {
      const wanted = versions.find(({ id }) => meat && this.#shelves[id]?.main.includes(meat))
      return wanted ?? versions[0] ?? []
    })
  }
  #merge(asked: Omit<PlanRequest, 'text'>, read: Understood | null) {
    const home = asked.home ?? this.prices.home
    if (!read) return { ...asked, home }
    const amount = read.budget === undefined ? asked.budget?.amount_minor : within(read.budget, 0, BUDGET)
    const people = { min: 0, max: PEOPLE }
    const adults = within(read.more === 'adult' ? asked.adults + 1 : read.adults, asked.adults, people)
    const kids = within(read.more === 'child' ? asked.kids + 1 : read.kids, asked.kids, people)
    const stocked = merged(home, read.home)
    // Naming what is at home asks for dishes that use it. Asking with nothing named cannot.
    const fromHome = read.home?.length || (read.stock && this.#stocked(stocked))
    return {
      ...asked,
      budget: amount === undefined ? null : { amount_minor: amount, currency: 'PHP' as const },
      ...(adults + kids > 0 ? { adults, kids } : {}),
      meal: read.meal ?? asked.meal,
      origin: read.origin ?? asked.origin,
      avoid: merged(asked.avoid, read.avoid),
      home: stocked,
      sort: read.cheaper ? ('cheapest' as const) : fromHome ? ('home' as const) : asked.sort,
    }
  }
  /** Whether anything is at home beyond what every kitchen is taken to have. */
  #stocked(home: string[]) {
    return home.some((id) => !this.prices.home.includes(id))
  }
  /** Leaving out the kind of food the best dish is built on, where that still leaves a dish. */
  #without(
    best: Dish,
    pantry: Nameable[],
    { avoid, home }: { avoid: string[]; home: string[] },
    rest: (avoid: string[]) => number,
  ) {
    const food = this.#shelves[best.recipeId]?.main.find((kind) => KINDS.includes(kind))
    const ids = food ? naming([food], pantry)[0]?.ids : undefined
    // Nobody is asked to leave out the food they have just said is in their kitchen.
    if (!food || !ids || ids.some((id) => home.includes(id))) return null
    const wider = [...new Set([...avoid, ...ids])].slice(0, LISTED)
    return rest(wider) > 0 ? { food, avoid: wider } : null
  }
  async plan(body: unknown): Promise<Plan> {
    const parsed = request.safeParse(body)
    if (!parsed.success) throw new StoreError(400, 'invalid_request')
    const { text, allow, ...rest } = parsed.data
    const recipes = this.#recipes()
    const pantry = pantryOf(recipes, this.#shelves)
    const said = text ? await reading(this.#reader, text, pantry, allow) : null
    const read = said?.read ?? null
    const asked = this.#merge(rest, read)
    const meal = asked.meal === 'auto' ? mealAt(asked.hour) : asked.meal
    const mains = recipes.filter(({ id }) => this.#servings[id])
    // A country with no main dish yet leaves the choice open.
    const near = mains.some(({ country: from }) => from === asked.place) ? asked.place : null
    const origin = asked.origin === 'auto' ? (near ?? 'any') : asked.origin
    const without = (avoid: string[]) =>
      mains.filter(
        ({ id, ingredients }) =>
          !avoid.includes(`dish_${id}`) &&
          !ingredients.some(({ ingredientId }) => avoid.includes(ingredientId)),
      )
    const allowed = without(asked.avoid)
    const candidate = (recipe: Recipe): Candidate[] => {
      const serving = this.#servings[recipe.id]
      return serving ? [{ recipe, serving }] : []
    }
    // Without a budget there is nothing to fit dishes to, so the reply asks for one.
    const wish = asked.budget ? { ...asked, budget: asked.budget, meal } : null
    // A message about an allergy nobody could place needs an answer before any dish.
    const unclear = Boolean(read?.allergy && read.unknown?.length)
    const here = ({ country: from }: Recipe) => origin === 'any' || from === origin
    const cook = (from: Recipe[]) =>
      unclear || !wish
        ? []
        : costed(this.#pick(from.filter(here), asked.meat).flatMap(candidate), wish, this.prices)
    const all = cook(allowed)
    const dishes = ranked(all, asked.sort)
    // "Plan my whole day" starts from the best dish and the meals the budget still covers.
    const [best] = dishes
    const whole = read?.day && best && !Object.keys(asked.menu).length
    const chosen: PlanRequest['menu'] = whole ? dayOf(best) : asked.menu
    // The day's menu may mix countries, and keeps only what may still be cooked.
    const picks = MEALS.flatMap((one) => {
      const recipe = allowed.find(({ id }) => id === chosen[one])
      return recipe ? candidate(recipe).map((found) => ({ meal: one, candidate: found })) : []
    })
    const menu = unclear || !wish ? null : menuOf(picks, wish, this.prices)
    const used = new Set(
      [...dishes, ...(menu ? [menu] : [])].flatMap(({ groceries }) => groceries.map(({ source }) => source)),
    )
    const { budget, adults, kids, locale, avoid, home, prices, meat, sort } = asked
    const suggestions =
      wish && best
        ? nextSteps({
            budget: wish.budget.amount_minor,
            adults,
            sort,
            all,
            shown: dishes,
            menu,
            stocked: this.#stocked(home),
            without: this.#without(best, pantry, { avoid, home }, (wider) => cook(without(wider)).length),
            most: { budget: BUDGET.max, people: PEOPLE },
          })
        : []
    const { provider } = this.#reader
    return {
      request: {
        budget,
        adults,
        kids,
        meal: asked.meal,
        origin: asked.origin,
        locale,
        avoid,
        home,
        prices,
        meat,
        menu: chosen,
        sort,
      },
      meal,
      origin,
      eaters: halves(asked) / 2,
      dishes,
      menu,
      understood: read,
      unclear,
      suggestions,
      reader: said?.reader ?? 'rules',
      ...(provider ? { model: { provider, failed: said?.failed ?? false } } : {}),
      sources: Object.fromEntries(Object.entries(this.prices.sources).filter(([key]) => used.has(key))),
      area: this.prices.area,
    }
  }
}
