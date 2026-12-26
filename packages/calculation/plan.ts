import type { Recipe, Scaled } from '../contracts/cooking.ts'
import type { Balance, Macros, Nutrition } from '../contracts/nutrition.ts'
import {
  type Basket,
  type Course,
  DAILY,
  type Dish,
  type Fit,
  type Grocery,
  type Meal,
  type Menu,
  type Money,
  type PlanRequest,
  type Serving,
  type Sort,
} from '../contracts/plan.ts'
import { distance, macrosOf } from './macros.ts'
import { rational, scaleRecipe, validPortions } from './scale.ts'

type Ratio = [bigint, bigint]
export type Price = {
  /** Nothing where no published price was found. */
  price_minor: number | null
  /** What that price buys, in `unit`. */
  size: number
  unit: string
  /** The smallest amount a shop sells. */
  step: number
  source: string | null
  /** How much one recipe unit is, in `unit`. */
  measures: Record<string, string>
  /** How much an adult portion takes where the recipe says "as needed". */
  person?: string | undefined
}
export type Book = { free: string[]; items: Record<string, Price> }
export type Feeds = { meals: Meal[]; feeds: number | null }
export type Candidate = {
  recipe: Recipe
  serving: Feeds
  /** The favourites in it, and what a serving holds, where anyone knows. */
  liked?: string[] | undefined
  nutrition?: Nutrition | null | undefined
}
export type Wish = Pick<PlanRequest, 'adults' | 'kids' | 'prices' | 'locale' | 'sort'> & {
  budget: Money
  meal: Meal
  home: string[]
  balance: boolean
  range: Balance['range']
}

const times = ([a, b]: Ratio, [c, d]: Ratio): Ratio => [a * c, b * d]
const plus = ([a, b]: Ratio, [c, d]: Ratio): Ratio => [a * d + c * b, b * d]
const upward = (n: bigint, d: bigint) => (n + d - 1n) / d

/** Adults and children, counted in half portions, so the sum is always whole. */
export const halves = ({ adults, kids }: Pick<PlanRequest, 'adults' | 'kids'>) => adults * 2 + kids

/** The smallest amount the recipe page can cook that feeds everyone, or nothing if none does. */
export function enough({ recipe, serving }: Candidate, eaters: number) {
  const portions =
    recipe.servings === null
      ? // Batches come in halves: people / feeds, rounded up to the next half.
        String(Math.ceil(eaters / (serving.feeds ?? 1)) / 2)
      : String(Math.ceil(eaters / 2))
  if (!validPortions(recipe, portions)) return null
  const makes = recipe.servings === null ? Number(portions) * (serving.feeds ?? 1) : Number(portions)
  return { portions, makes }
}

type Need = { name: Grocery['name']; amount: Ratio; texts: string[] }
type Needs = Map<string, Need>
/** Everything a dish uses, in the unit its price is in. A range counts at its larger end. */
function needsOf(scaled: Scaled, makes: number, book: Book): Needs {
  const needs: Needs = new Map()
  for (const line of scaled.lines) {
    if (line.optional) continue
    const item = book.items[line.ingredientId]
    if (!item && !book.free.includes(line.ingredientId)) throw new Error(`No entry for ${line.ingredientId}`)
    let amount: Ratio = [0n, 1n]
    if (item) {
      const measure = line.scaled ? item.measures[line.scaled.unit] : item.person
      if (!measure) throw new Error(`No measure for ${line.ingredientId}`)
      const count = line.scaled ? rational(line.scaled.max ?? line.scaled.min) : rational(String(makes))
      amount = times(rational(measure), count)
    }
    const known = needs.get(line.ingredientId)
    needs.set(line.ingredientId, {
      name: known?.name ?? line.name,
      amount: known ? plus(known.amount, amount) : amount,
      texts: [...(known?.texts ?? []), line.measurement],
    })
  }
  return needs
}
/** One shop for several dishes, so an opened bottle is paid for once. */
function together(all: Needs[]) {
  const sum: Needs = new Map()
  for (const needs of all)
    for (const [id, need] of needs) {
      const known = sum.get(id)
      sum.set(
        id,
        known
          ? { ...known, amount: plus(known.amount, need.amount), texts: [...known.texts, ...need.texts] }
          : need,
      )
    }
  return sum
}
const fit = (spent: number, unpriced: number, budget: number): Fit =>
  spent > budget ? 'over' : unpriced ? 'unsure' : 'fits'

/** Shops sell whole packs, so a pinch still costs a packet. */
function basket(needs: Needs, book: Book, wish: Wish): Basket {
  const groceries: Grocery[] = []
  let used: Ratio = [0n, 1n]
  for (const [ingredientId, { name, amount, texts }] of needs) {
    const item = book.items[ingredientId]
    if (!item) {
      groceries.push({
        ingredientId,
        name,
        needs: texts,
        buy: null,
        price: null,
        cost_minor: 0,
        home: false,
        source: null,
      })
      continue
    }
    const home = wish.home.includes(ingredientId)
    const own = wish.prices[ingredientId]
    const each = own ?? item.price_minor
    const [n, d] = amount
    const count = Number(upward(n, d * BigInt(item.step)))
    const cost =
      each === null
        ? null
        : Number(upward(BigInt(each) * BigInt(item.step) * BigInt(count), BigInt(item.size)))
    if (each !== null && !home) used = plus(used, times(amount, [BigInt(each), BigInt(item.size)]))
    groceries.push({
      ingredientId,
      name,
      needs: texts,
      buy: { count, size: item.step, unit: item.unit, per: item.size },
      price: each === null ? null : { amount_minor: each, size: item.size },
      cost_minor: home ? 0 : cost,
      home,
      source: own !== undefined ? 'own' : each === null ? null : item.source,
    })
  }
  const total = groceries.reduce((sum, one) => sum + (one.cost_minor ?? 0), 0)
  const unpriced = groceries.filter((one) => one.cost_minor === null).length
  const budget = wish.budget.amount_minor
  const sold = groceries.filter((one) => one.buy)
  return {
    groceries,
    total_minor: total,
    used_minor: Number(upward(...used)),
    unpriced,
    left_minor: budget - total,
    fits: fit(total, unpriced, budget),
    stocked: { have: sold.filter((one) => one.home).length, of: sold.length },
  }
}

type Sized = Candidate & Serving & { needs: Needs }
function size(candidate: Candidate, wish: Wish, book: Book): Sized | null {
  const found = enough(candidate, halves(wish))
  if (!found) return null
  const { recipe } = candidate
  return {
    ...candidate,
    ...found,
    recipeId: recipe.id,
    version: recipe.version,
    guessed: recipe.servings === null,
    needs: needsOf(scaleRecipe(recipe, found.portions, wish.locale), found.makes, book),
  }
}
const macrosFor = (dishes: Candidate[], wish: Wish) =>
  macrosOf(
    dishes.map(({ nutrition }) => nutrition ?? null),
    wish.range,
  )
// A missing price is said on the card. It does not push a cheap dish behind a dear one.
const within = ({ fits }: Pick<Basket, 'fits'>) => Number(fits !== 'over')
const servingOf = ({ recipeId, version, portions, makes, guessed }: Sized): Serving => ({
  recipeId,
  version,
  portions,
  makes,
  guessed,
})
/** Nobody can say how balanced a dish without numbers is, so it comes after all that have them. */
const away = (macros: Macros | null, range: Balance['range']) =>
  macros ? distance(macros, range) : Number.POSITIVE_INFINITY
/** Infinity less infinity is no number, so two unknowns are told apart from a difference first. */
const nearer = (a: number, b: number) => (a === b ? 0 : a - b)
const likes = (a: { liked?: string[] | undefined }, b: { liked?: string[] | undefined }) =>
  (b.liked?.length ?? 0) - (a.liked?.length ?? 0)
/**
 * The three meals of the day around this dish, which may be a snack. Each gets the dish that adds
 * least to one shared shop, after whatever this person asked to come first: a balanced day, then
 * their favourites.
 */
function dayFrom(first: Sized, own: Basket, all: Sized[], wish: Wish, book: Book): Course[] {
  const { meal } = wish
  const courses = new Map<Meal, Course>([
    [
      meal,
      {
        meal,
        recipeId: first.recipeId,
        added_minor: own.total_minor,
        left_minor: own.left_minor,
        fits: own.fits,
      },
    ],
  ])
  let chosen = [first]
  let spent = own.total_minor
  for (const other of DAILY) {
    if (other === meal) continue
    // Nobody wants the same dish twice in a day.
    const [best] = all
      .filter((dish) => dish.serving.meals.includes(other) && !chosen.includes(dish))
      .map((dish) => {
        const day = [...chosen, dish]
        return {
          dish,
          shop: basket(together(day.map((one) => one.needs)), book, wish),
          off: wish.balance ? away(macrosFor(day, wish), wish.range) : 0,
        }
      })
      .sort(
        (a, b) =>
          within(b.shop) - within(a.shop) ||
          nearer(a.off, b.off) ||
          likes(a.dish, b.dish) ||
          a.shop.total_minor - b.shop.total_minor,
      )
    courses.set(other, {
      meal: other,
      recipeId: best?.dish.recipeId ?? null,
      added_minor: best ? best.shop.total_minor - spent : 0,
      left_minor: best?.shop.left_minor ?? wish.budget.amount_minor - spent,
      fits: best?.shop.fits ?? 'over',
    })
    if (best && best.shop.fits !== 'over') {
      chosen = [...chosen, best.dish]
      spent = best.shop.total_minor
    }
  }
  return DAILY.flatMap((one) => courses.get(one) ?? [])
}
/** Every dish that can feed these people at this meal, with its shop worked out, in no order yet. */
export function costed(candidates: Candidate[], wish: Wish, book: Book): Dish[] {
  const all = candidates.flatMap((candidate) => size(candidate, wish, book) ?? [])
  return all
    .filter(({ serving }) => serving.meals.includes(wish.meal))
    .map((one): Dish => {
      const own = basket(one.needs, book, wish)
      return {
        ...servingOf(one),
        ...own,
        day: dayFrom(one, own, all, wish, book),
        liked: one.liked ?? [],
        macros: macrosFor([one], wish),
      }
    })
}
/** What this person asked to come first, beside the order. */
export type Taste = { balance: boolean; range: Balance['range'] }
/**
 * The best of these dishes, at most `limit`. By value: first those the budget covers, then what
 * this person asked for (balanced dishes, then their favourites), then those that leave room for
 * more of the day's meals, then the cheapest. By what is at home: those the budget covers, then
 * the dish with the largest share already there. Cheapest first is only that.
 */
export function ranked(dishes: Dish[], sort: Sort, taste: Taste, limit = 5): Dish[] {
  const reach = ({ day }: Dish) => day.filter(({ fits }) => fits !== 'over').length
  // Two shares are compared by multiplying across, so nothing is divided or rounded.
  const there = (a: Dish, b: Dish) => b.stocked.have * a.stocked.of - a.stocked.have * b.stocked.of
  const cheaper = (a: Dish, b: Dish) => a.total_minor - b.total_minor
  const balanced = ({ macros }: Dish) => Number(taste.balance && macros?.state === 'balanced')
  const off = ({ macros }: Dish) => (taste.balance ? away(macros, taste.range) : 0)
  // A balanced dish leads. Among the rest a favourite counts for more than a few points of percent.
  const asked = (a: Dish, b: Dish) => balanced(b) - balanced(a) || likes(a, b) || nearer(off(a), off(b)) || 0
  return [...dishes]
    .sort((a, b) =>
      sort === 'cheapest'
        ? cheaper(a, b)
        : within(b) - within(a) ||
          (sort === 'home' ? there(a, b) || asked(a, b) : asked(a, b) || reach(b) - reach(a)) ||
          cheaper(a, b),
    )
    .slice(0, limit)
}
export const suggest = (candidates: Candidate[], wish: Wish, book: Book, limit = 5) =>
  ranked(costed(candidates, wish, book), wish.sort, wish, limit)
/** One shopping list for the dishes picked for the day. Picks that cannot feed everyone drop out. */
export function menuOf(picks: { meal: Meal; candidate: Candidate }[], wish: Wish, book: Book): Menu | null {
  const sized = picks.flatMap(({ meal, candidate }) => {
    const one = size(candidate, wish, book)
    return one ? [{ meal, one }] : []
  })
  if (!sized.length) return null
  const shop = basket(together(sized.map(({ one }) => one.needs)), book, wish)
  // What each line costs when every dish is shopped for by itself, to set beside the one shop.
  const alone = new Map<string, number>()
  for (const { one } of sized)
    for (const line of basket(one.needs, book, wish).groceries)
      alone.set(line.ingredientId, (alone.get(line.ingredientId) ?? 0) + (line.cost_minor ?? 0))
  const apart = [...alone.values()].reduce((sum, cost) => sum + cost, 0)
  return {
    ...shop,
    macros: macrosFor(
      sized.map(({ one }) => one),
      wish,
    ),
    courses: sized.map(({ meal, one }) => ({ meal, ...servingOf(one) })),
    apart_minor: apart,
    // Packs are rounded up once instead of once a dish, so together is never the dearer way.
    saved_minor: apart - shop.total_minor,
    shared: shop.groceries
      .filter((line) => (alone.get(line.ingredientId) ?? 0) > (line.cost_minor ?? 0))
      .map(({ name }) => name),
  }
}
