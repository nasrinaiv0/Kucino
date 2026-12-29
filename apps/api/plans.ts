import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { distance, macrosOf } from '../../packages/calculation/macros.ts'
import { type Candidate, costed, halves, menuOf, ranked } from '../../packages/calculation/plan.ts'
import type { Recipe } from '../../packages/contracts/cooking.ts'
import { ALLERGENS } from '../../packages/contracts/nutrition.ts'
import {
  type Basket,
  type Dish,
  MEALS,
  type Meal,
  type Plan,
  type PlanRequest,
  PROVIDERS,
  SORTS,
  type Sort,
  type Understood,
  type Week,
} from '../../packages/contracts/plan.ts'
import { alcoholOf } from '../../packages/domain/alcohol.ts'
import { slug } from '../../packages/domain/catalog.ts'
import { type Dangers, POISONS } from '../../packages/domain/danger.ts'
import { FOODS, foodOf, likedIn } from '../../packages/domain/foods.ts'
import { type Nameable, naming } from '../../packages/domain/words.ts'
import { Facts } from './facts.ts'
import { dayOf, nextSteps } from './follow.ts'
import { pantryOf } from './pantry.ts'
import { type Reader, readerFor, reading } from './reader.ts'
import { anybody, BUDGET, country, household, LISTED, menu, PEOPLE, week } from './requests.ts'
import { StoreError } from './store.ts'
import { type Collection, weekFor } from './week.ts'

const request = z
  .strictObject({
    ...household,
    // Left out by an app from before these were asked for.
    allergies: household.allergies.default([]),
    like: household.like.default([]),
    balance: household.balance.default(false),
    meal: z.enum(['auto', ...MEALS]),
    place: country.nullable(),
    hour: z.int().min(0).max(23),
    menu,
    sort: z.enum(SORTS),
    text: z.string().trim().max(300).optional(),
    allow: z.enum(PROVIDERS).optional(),
  })
  .refine(anybody)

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
const shelving = z.record(
  z.string(),
  z.looseObject({ type: z.string(), main: z.array(z.string()), of: z.string().optional() }),
)
const dangers = z.record(slug, z.enum(POISONS))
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

/** Cheapest first pays no heed to favourites or macros, so a message that asks for either ends it. */
function sorted({ cheaper, balance, like }: Understood, fromHome: boolean, old: Sort): Sort {
  if (cheaper) return 'cheapest'
  if (fromHome) return 'home'
  return (balance || like?.length) && old === 'cheapest' ? 'value' : old
}
const made = ({ ingredients }: Recipe) => ingredients.map(({ ingredientId }) => ingredientId)
/** Whether a dish is left out, by its own name or by a food in it. */
const refused = (recipe: Recipe, avoid: string[]) =>
  avoid.includes(`dish_${recipe.id}`) || made(recipe).some((food) => avoid.includes(food))

/**
 * Whether the planner may ever name a dish. One that is dangerous without an expert, or a drink with
 * alcohol, is there for whoever looks for it, and is never proposed.
 */
export function proposable({ id, ingredients }: Recipe, danger: Dangers, type?: string) {
  if (danger[id]) return false
  const lines = ingredients.map(({ name, prep }) => ({ food: name.en, how: prep.en }))
  return type !== 'drink' || alcoholOf(lines, true) === null
}

export class Planner {
  readonly prices = book.parse(load('content/prices.json'))
  #servings = servings.parse(load('content/meals.json'))
  #shelves = shelving.parse(load('content/shelves.json'))
  #recipes: () => Recipe[]
  #reader: Reader
  #facts: Facts
  /** The reader is the fixed rules unless the owner's environment switches a model on. */
  constructor(
    recipes: () => Recipe[],
    reader: Reader = readerFor(process.env),
    facts = new Facts(),
    danger: Dangers = dangers.parse(load('content/danger.json')),
  ) {
    // Nothing further on ever sees these, so no plan, week or answer in the chat can name one.
    this.#recipes = () =>
      recipes().filter((recipe) => proposable(recipe, danger, this.#shelves[recipe.id]?.type))
    this.#reader = reader
    this.#facts = facts
    for (const [id, { source, price_minor }] of Object.entries(this.prices.items))
      if (price_minor === null ? source : !source || !this.prices.sources[source])
        throw new Error(`The price of ${id} needs a source, and only a price may have one`)
  }
  /** The dishes these people may be shown. Any other is, for them, not in the collection. */
  #shown(diet: PlanRequest['diet'] = 'any') {
    return this.#recipes().filter((recipe) => this.#facts.suits(made(recipe), diet))
  }
  /** The dish this is a version of. */
  #family(id: string) {
    return this.#shelves[id]?.of ?? id
  }
  #families(recipes: Recipe[]) {
    const families = new Map<string, Recipe[]>()
    for (const recipe of recipes) {
      const family = this.#family(recipe.id)
      families.set(family, [...(families.get(family) ?? []), recipe])
    }
    return families
  }
  /**
   * One version of each dish: the meat wanted if it may be used, else one with a favourite, else
   * the nearest to balanced where that was asked for, else the first that may.
   */
  #pick(recipes: Recipe[], { meat, like, balance }: Pick<PlanRequest, 'meat' | 'like' | 'balance'>) {
    const { range } = this.#facts.balance
    const off = (recipe: Recipe) => {
      const macros = macrosOf([this.#facts.of(recipe).nutrition], range)
      return macros ? distance(macros, range) : Number.MAX_SAFE_INTEGER
    }
    const count = (recipe: Recipe) => this.#liked(recipe, like).length
    return [...this.#families(recipes).values()].flatMap((versions) => {
      const wanted = versions.find(({ id }) => meat && this.#shelves[id]?.main.includes(meat))
      if (wanted || versions.length < 2) return wanted ?? versions[0] ?? []
      const [best] = [...versions].sort((a, b) => count(b) - count(a) || (balance ? off(a) - off(b) : 0))
      return best ?? []
    })
  }
  /**
   * The favourites that can still come: foods by their own id, and a dish by the name its
   * versions share. One that is left out altogether would only promise what cannot come.
   */
  #wanted(like: string[], { avoid, allergies, diet }: Pick<PlanRequest, 'avoid' | 'allergies' | 'diet'>) {
    const out = (food: string[]) =>
      food.some((id) => avoid.includes(id)) || this.#facts.risks(food, allergies)
    const never = (id: string) => out([id]) || !this.#facts.suits([id], diet ?? 'any')
    const foods = FOODS.filter(({ id, ids }) => like.includes(id) && !ids.every(never))
    const asked = new Set(like.filter((id) => id.startsWith('dish_')).map((id) => this.#family(id.slice(5))))
    const dishes = [...this.#families(this.#shown(diet))].filter(
      ([family, versions]) =>
        asked.has(family) && !versions.every((one) => avoid.includes(`dish_${one.id}`) || out(made(one))),
    )
    return [...foods.map(({ id }) => id), ...dishes.map(([family]) => `dish_${family}`)]
  }
  #liked(recipe: Recipe, like: string[]) {
    const family = `dish_${this.#family(recipe.id)}`
    return [...likedIn(made(recipe), like), ...like.filter((id) => id === family)]
  }
  /** A dish as the sums need it, or nothing where nobody has said which meals it suits. */
  #candidate(recipe: Recipe, like: string[]): Candidate | null {
    const serving = this.#servings[recipe.id]
    if (!serving) return null
    return { recipe, serving, liked: this.#liked(recipe, like), nutrition: this.#facts.of(recipe).nutrition }
  }
  /** Who published the prices on these lists. */
  #sources(shops: Pick<Basket, 'groceries'>[]) {
    const used = new Set(shops.flatMap(({ groceries }) => groceries.map(({ source }) => source)))
    return Object.fromEntries(Object.entries(this.prices.sources).filter(([key]) => used.has(key)))
  }
  #merge(asked: Omit<PlanRequest, 'text'>, read: Understood | null, pantry: Nameable[]) {
    const home = asked.home ?? this.prices.home
    if (!read) return { ...asked, home, like: this.#wanted(asked.like, asked) }
    const amount = read.budget === undefined ? asked.budget?.amount_minor : within(read.budget, 0, BUDGET)
    const people = { min: 0, max: PEOPLE }
    const adults = within(read.more === 'adult' ? asked.adults + 1 : read.adults, asked.adults, people)
    const kids = within(read.more === 'child' ? asked.kids + 1 : read.kids, asked.kids, people)
    const stocked = merged(home, read.home)
    // Naming what is at home asks for dishes that use it. Asking with nothing named cannot.
    const fromHome = read.home?.length || (read.stock && this.#stocked(stocked))
    // Liking a food again undoes having left it out. An allergy goes only where it was set.
    const back = new Set(
      (read.like ?? []).flatMap(({ word, ids }) => [
        ...ids.flatMap((id) => foodOf(id)?.ids ?? []),
        ...naming([word], pantry).flatMap((one) => one.ids),
      ]),
    )
    const avoid = merged(
      asked.avoid.filter((id) => !back.has(id)),
      read.avoid,
    )
    const allergies = ALLERGENS.filter((id) => asked.allergies.includes(id) || read.allergens?.includes(id))
    return {
      ...asked,
      budget: amount === undefined ? null : { amount_minor: amount, currency: 'PHP' as const },
      ...(adults + kids > 0 ? { adults, kids } : {}),
      meal: read.meal ?? asked.meal,
      origin: read.origin ?? asked.origin,
      avoid,
      allergies,
      like: this.#wanted(merged(asked.like, read.like), { avoid, allergies, diet: asked.diet }),
      balance: read.balance ?? asked.balance,
      home: stocked,
      sort: sorted(read, Boolean(fromHome), asked.sort),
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
    { avoid, home, like }: Pick<PlanRequest, 'avoid' | 'like'> & { home: string[] },
    rest: (avoid: string[]) => number,
  ) {
    const food = this.#shelves[best.recipeId]?.main.find((kind) => KINDS.includes(kind))
    const ids = food ? naming([food], pantry)[0]?.ids : undefined
    // Nobody is asked to leave out the food they have just said is in their kitchen, or is a favourite.
    if (!food || !ids || ids.some((id) => home.includes(id)) || likedIn(ids, like).length) return null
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
    const asked = this.#merge(rest, read, pantry)
    const meal = asked.meal === 'auto' ? mealAt(asked.hour) : asked.meal
    const mains = this.#shown(asked.diet).filter(({ id }) => this.#servings[id])
    // A country with no dish yet for this meal leaves the choice open.
    const near = mains.some(
      ({ id, country: from }) => from === asked.place && this.#servings[id]?.meals.includes(meal),
    )
      ? asked.place
      : null
    const origin = asked.origin === 'auto' ? (near ?? 'any') : asked.origin
    // An allergy comes before every other choice, so nothing further on can bring a dish back.
    const eatable = mains.filter((recipe) => !this.#facts.risks(made(recipe), asked.allergies))
    const without = (avoid: string[], from = eatable) => from.filter((recipe) => !refused(recipe, avoid))
    const allowed = without(asked.avoid)
    const candidate = (recipe: Recipe) => this.#candidate(recipe, asked.like) ?? []
    const { range } = this.#facts.balance
    // Without a budget there is nothing to fit dishes to, so the reply asks for one.
    const wish = asked.budget ? { ...asked, budget: asked.budget, meal, range } : null
    // A message about an allergy nobody could place needs an answer before any dish.
    const unclear = Boolean(read?.allergy && read.unknown?.length)
    const here = ({ country: from }: Recipe) => origin === 'any' || from === origin
    const cook = (from: Recipe[]) =>
      unclear || !wish
        ? []
        : costed(this.#pick(from.filter(here), asked).flatMap(candidate), wish, this.prices)
    const all = cook(allowed)
    const taste = { balance: asked.balance, range }
    const dishes = ranked(all, asked.sort, taste)
    /** The dishes for this meal, whatever their version. */
    const served = (from: Recipe[]) =>
      this.#families(from.filter((one) => here(one) && this.#servings[one.id]?.meals.includes(meal))).size
    const leftOut = served(without(asked.avoid, mains)) - served(allowed)
    // "Plan my whole day" starts from the best dish and the meals the budget still covers.
    const [best] = dishes
    const whole = read?.day && best && !Object.keys(asked.menu).length
    const chosen: PlanRequest['menu'] = whole ? dayOf(best) : asked.menu
    // The day's menu may mix countries, and keeps only what may still be cooked.
    const picks = MEALS.flatMap((one) => {
      const recipe = allowed.find(({ id }) => id === chosen[one])
      const found = recipe && this.#candidate(recipe, asked.like)
      return found ? [{ meal: one, candidate: found }] : []
    })
    const menu = unclear || !wish ? null : menuOf(picks, wish, this.prices)
    const { budget, adults, kids, locale, avoid, allergies, like, balance, home, prices, meat, sort } = asked
    const suggestions =
      wish && best
        ? nextSteps({
            budget: wish.budget.amount_minor,
            adults,
            sort,
            taste,
            all,
            shown: dishes,
            menu,
            stocked: this.#stocked(home),
            without: this.#without(
              best,
              pantry,
              { avoid, home, like },
              (wider) => cook(without(wider)).length,
            ),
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
        allergies,
        diet: asked.diet,
        like,
        balance,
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
      leftOut,
      balance: this.#facts.balance,
      suggestions,
      reader: said?.reader ?? 'rules',
      ...(provider ? { model: { provider, failed: said?.failed ?? false } } : {}),
      sources: this.#sources([...dishes, ...(menu ? [menu] : [])]),
      area: this.prices.area,
    }
  }
  /** A dish for every open meal of up to seven days, and one shop for all of them. */
  week(body: unknown): Week {
    const parsed = week.safeParse(body)
    if (!parsed.success) throw new StoreError(400, 'invalid_request')
    const asked = { ...parsed.data, home: parsed.data.home ?? this.prices.home }
    const { origin, avoid, allergies } = asked
    const like = this.#wanted(asked.like, asked)
    const collection: Collection = {
      book: this.prices,
      range: this.#facts.balance.range,
      // An allergy comes before every other reason.
      barred: (recipe) =>
        this.#facts.risks(made(recipe), allergies) ? 'allergy' : refused(recipe, avoid) ? 'avoid' : null,
      choice: (recipe) => {
        const found = this.#candidate(recipe, like)
        return found && { ...found, family: this.#family(recipe.id) }
      },
      pick: (recipes) => this.#pick(recipes, { ...asked, like }),
      recipes: this.#shown(asked.diet),
    }
    const { budget, adults, kids, diet, home, prices, days } = asked
    const found = weekFor(asked, collection)
    return {
      request: { budget, adults, kids, origin, avoid, allergies, diet, home, prices, days },
      ...found,
      eaters: halves(asked) / 2,
      sources: this.#sources(found.shop ? [found.shop] : []),
      area: this.prices.area,
    }
  }
}
