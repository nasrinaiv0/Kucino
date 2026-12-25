import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { type Candidate, halves, menuOf, suggest } from '../../packages/calculation/plan.ts'
import type { Recipe } from '../../packages/contracts/cooking.ts'
import {
  MEALS,
  type Meal,
  type Plan,
  type PlanRequest,
  type Understood,
} from '../../packages/contracts/plan.ts'
import { GROUPS, type Nameable, readRequest } from '../../packages/domain/ask.ts'
import { slug } from '../../packages/domain/catalog.ts'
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
    sort: z.enum(['value', 'cheapest']),
    text: z.string().trim().max(300).optional(),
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

/** Reads a typed message. Rules by default; a language model where the owner has turned one on. */
export type Reader = {
  kind: Plan['reader']
  read: (text: string, pantry: Nameable[], locale: PlanRequest['locale']) => Promise<Understood>
}
export const rules: Reader = { kind: 'rules', read: async (text, pantry) => readRequest(text, pantry) }

export class Planner {
  readonly prices = book.parse(load('content/prices.json'))
  #servings = servings.parse(load('content/meals.json'))
  #shelves = shelving.parse(load('content/shelves.json'))
  #recipes: () => Recipe[]
  #reader: Reader
  constructor(recipes: () => Recipe[], reader: Reader = rules) {
    this.#recipes = recipes
    this.#reader = reader
    for (const [id, { source, price_minor }] of Object.entries(this.prices.items))
      if (price_minor === null ? source : !source || !this.prices.sources[source])
        throw new Error(`The price of ${id} needs a source, and only a price may have one`)
  }
  /** Ingredients by name, allergens as recipes declare them, and everyday groups such as "meat". */
  #pantry(recipes: Recipe[]): Nameable[] {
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
          .filter(({ id }) => this.#shelves[id]?.main.some((kind) => main.includes(kind)))
          .map(({ id }) => `dish_${id}`),
      ],
      names: words,
    }))
    // The id is the plainest name there is: "rice", "oil", "soy".
    const single = [...names].map(([id, words]) => ({ ids: [id], names: [id.replace('_', ' '), ...words] }))
    return [...single, ...declared.values(), ...groups]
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
    const adults = within(read.adults, asked.adults, { min: 0, max: PEOPLE })
    const kids = within(read.kids, asked.kids, { min: 0, max: PEOPLE })
    return {
      ...asked,
      budget: amount === undefined ? null : { amount_minor: amount, currency: 'PHP' as const },
      ...(adults + kids > 0 ? { adults, kids } : {}),
      meal: read.meal ?? asked.meal,
      origin: read.origin ?? asked.origin,
      avoid: merged(asked.avoid, read.avoid),
      home: merged(home, read.home),
      sort: read.cheaper ? ('cheapest' as const) : asked.sort,
    }
  }
  async plan(body: unknown): Promise<Plan> {
    const parsed = request.safeParse(body)
    if (!parsed.success) throw new StoreError(400, 'invalid_request')
    const { text, ...rest } = parsed.data
    const recipes = this.#recipes()
    const read = text ? await this.#reader.read(text, this.#pantry(recipes), rest.locale) : null
    const asked = this.#merge(rest, read)
    const meal = asked.meal === 'auto' ? mealAt(asked.hour) : asked.meal
    const mains = recipes.filter(({ id }) => this.#servings[id])
    // A country with no main dish yet leaves the choice open.
    const near = mains.some(({ country: from }) => from === asked.place) ? asked.place : null
    const origin = asked.origin === 'auto' ? (near ?? 'any') : asked.origin
    const allowed = mains.filter(
      ({ id, ingredients }) =>
        !asked.avoid.includes(`dish_${id}`) &&
        !ingredients.some(({ ingredientId }) => asked.avoid.includes(ingredientId)),
    )
    const candidate = (recipe: Recipe): Candidate[] => {
      const serving = this.#servings[recipe.id]
      return serving ? [{ recipe, serving }] : []
    }
    // Without a budget there is nothing to fit dishes to, so the reply asks for one.
    const wish = asked.budget ? { ...asked, budget: asked.budget, meal } : null
    // A message about an allergy nobody could place needs an answer before any dish.
    const unclear = Boolean(read?.allergy && read.unknown?.length)
    const local_ = allowed.filter(({ country: from }) => origin === 'any' || from === origin)
    const dishes =
      unclear || !wish ? [] : suggest(this.#pick(local_, asked.meat).flatMap(candidate), wish, this.prices)
    // "Plan my whole day" starts from the best dish and the meals the budget still covers.
    const [best] = dishes
    const whole = read?.day && best && !Object.keys(asked.menu).length
    const chosen: PlanRequest['menu'] = whole
      ? Object.fromEntries(
          best.day.flatMap((c) => (c.recipeId && c.fits !== 'over' ? [[c.meal, c.recipeId]] : [])),
        )
      : asked.menu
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
      reader: this.#reader.kind,
      sources: Object.fromEntries(Object.entries(this.prices.sources).filter(([key]) => used.has(key))),
      area: this.prices.area,
    }
  }
}
