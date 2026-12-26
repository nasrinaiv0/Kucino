import type { Meal } from '../contracts/plan.ts'
import { type Candidate, likes, nearer, offBalance, type Sized, type Wish } from './plan.ts'
import { type Book, saving, together } from './shop.ts'

/** One meal of one day, counted from the first. */
export type Slot = { day: number; meal: Meal }
/** A dish, and the name all its versions share. */
export type Choice = Candidate & { family: string }
export type Dish = Sized<Choice>
/** `chosen` by the person, so Kucino never changes it. */
export type Cooked = Slot & { dish: Dish; chosen: boolean }
export type Kitchen = Pick<Wish, 'balance' | 'home' | 'prices' | 'range'>

/** How often each dish comes, whichever version of it. */
export function timesOf(cooked: readonly Cooked[]) {
  const times = new Map<string, number>()
  for (const { dish } of cooked) times.set(dish.family, (times.get(dish.family) ?? 0) + 1)
  return times
}
/** Days to the nearest other day a dish is cooked on, before or after. */
export const sinceOf = (family: string, day: number, cooked: readonly Cooked[]) =>
  Math.min(
    ...cooked
      .filter((one) => one.dish.family === family && one.day !== day)
      .map((one) => Math.abs(one.day - day)),
  )

type Swap = { at: number; into: Dish; saved: number; lost: number; since: number; off: number }
/**
 * The swap that brings the shop down most for the variety it costs, or nothing where none does. A
 * dish counts once the first time it comes, a half the second time and a third the third, so the
 * last kare-kare of a week is given up long after one of three.
 */
function best(cooked: readonly Cooked[], from: readonly Dish[], wish: Kitchen, book: Book): Swap | null {
  const shop = together(cooked.map(({ dish }) => dish.needs))
  const times = timesOf(cooked)
  const known = new Map<string, number>()
  const saved = (out: Dish, into: Dish) => {
    const key = `${out.recipeId} ${into.recipeId}`
    const sum = known.get(key) ?? saving(shop, out.needs, into.needs, book, wish)
    known.set(key, sum)
    return sum
  }
  // A swap that costs no variety comes before all that do. Two of them go by what they save.
  const worth = ({ saved: less, lost }: Swap) => (lost > 0 ? less / lost : Number.POSITIVE_INFINITY)
  const swaps = cooked.flatMap(({ day, meal, dish, chosen }, at): Swap[] => {
    if (chosen) return []
    const rest = cooked.filter((one) => one.day === day && one.dish !== dish).map((one) => one.dish)
    return from
      .filter(({ family, serving }) => serving.meals.includes(meal) && family !== dish.family)
      .filter(({ family }) => !rest.some((one) => one.family === family))
      .filter((into) => saved(dish, into) > 0)
      .map((into) => ({
        at,
        into,
        saved: saved(dish, into),
        lost: 1 / (times.get(dish.family) ?? 1) - 1 / ((times.get(into.family) ?? 0) + 1),
        since: sinceOf(into.family, day, cooked),
        off: offBalance([...rest, into], wish),
      }))
  })
  const [first] = swaps.sort(
    (a, b) =>
      nearer(worth(b), worth(a)) ||
      b.saved - a.saved ||
      nearer(b.since, a.since) ||
      nearer(a.off, b.off) ||
      likes(a.into, b.into),
  )
  return first ?? null
}
/** The week as it is and every cheaper one on the way down, a swap at a time, each less than the one before. */
export function downFrom(week: Cooked[], from: readonly Dish[], wish: Kitchen, book: Book): Cooked[][] {
  const weeks = [week]
  for (let now = week; ; ) {
    const swap = best(now, from, wish, book)
    if (!swap) return weeks
    now = now.map((one, at) => (at === swap.at ? { ...one, dish: swap.into } : one))
    weeks.push(now)
  }
}
