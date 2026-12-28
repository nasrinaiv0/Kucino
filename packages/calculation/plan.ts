import type { Recipe } from '../contracts/cooking.ts'
import type { Balance, Macros, Nutrition } from '../contracts/nutrition.ts'
import {
  type Basket,
  type Course,
  DAILY,
  type Dish,
  type Meal,
  type Menu,
  type Money,
  type PlanRequest,
  type Serving,
  type Sort,
} from '../contracts/plan.ts'
import { distance, macrosOf } from './macros.ts'
import { scaleRecipe, validPortions } from './scale.ts'
import { against, type Book, billOf, type Needs, needsOf, together } from './shop.ts'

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

/** A dish in the amount that feeds everyone, and what that takes from the shop. */
export type Sized<Kind extends Candidate = Candidate> = Kind & Serving & { needs: Needs }
export function size<Kind extends Candidate>(
  candidate: Kind,
  wish: Pick<Wish, 'adults' | 'kids' | 'locale'>,
  book: Book,
): Sized<Kind> | null {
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
function basket(needs: Needs, book: Book, wish: Wish): Basket {
  const bill = billOf(needs, book, wish)
  return { ...bill, ...against(bill, wish.budget.amount_minor) }
}
const macrosFor = (dishes: Candidate[], wish: Pick<Wish, 'range'>) =>
  macrosOf(
    dishes.map(({ nutrition }) => nutrition ?? null),
    wish.range,
  )
// A missing price is said on the card. It does not push a cheap dish behind a dear one.
const within = ({ fits }: Pick<Basket, 'fits'>) => Number(fits !== 'over')
export const servingOf = ({ recipeId, version, portions, makes, guessed }: Sized): Serving => ({
  recipeId,
  version,
  portions,
  makes,
  guessed,
})
/** Nobody can say how balanced a dish without numbers is, so it comes after all that have them. */
const away = (macros: Macros | null, range: Balance['range']) =>
  macros ? distance(macros, range) : Number.POSITIVE_INFINITY
/** How far a day with these dishes lies from the advised ranges. Nothing to weigh unless it was asked for. */
export const offBalance = (day: Candidate[], wish: Pick<Wish, 'balance' | 'range'>) =>
  wish.balance ? away(macrosFor(day, wish), wish.range) : 0
/** Infinity less infinity is no number, so two unknowns are told apart from a difference first. */
export const nearer = (a: number, b: number) => (a === b ? 0 : a - b)
export const likes = (a: { liked?: string[] | undefined }, b: { liked?: string[] | undefined }) =>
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
          off: offBalance(day, wish),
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
