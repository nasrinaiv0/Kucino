import type { Money, Serving, Shop } from '../contracts/plan.ts'
import { likes, nearer, offBalance, servingOf, size, type Wish } from './plan.ts'
import { against, type Bill, type Book, billOf, together } from './shop.ts'
import { type Choice, type Cooked, type Dish, downFrom, type Slot, sinceOf, timesOf } from './swap.ts'

export type { Choice, Slot } from './swap.ts'
export type WeekWish = Omit<Wish, 'budget' | 'meal' | 'sort'> & { budget: Money | null }
export type Planned = { courses: (Slot & { serving: Serving })[]; shop: Shop | null }

/** A dish that could fill one open meal, and what speaks for it. */
type Option = {
  dish: Dish
  /** The one shop for the week so far with this dish in it. */
  total: number
  times: number
  since: number
  off: number
}
type Order = (a: Option, b: Option) => number

const cheaper: Order = (a, b) => a.total - b.total
/** Different dishes first. What is left equal stays in the order of the collection. */
const varied: Order = (a, b) =>
  a.times - b.times ||
  nearer(b.since, a.since) ||
  nearer(a.off, b.off) ||
  likes(a.dish, b.dish) ||
  cheaper(a, b)
const thrifty: Order = (a, b) => cheaper(a, b) || varied(a, b)

function options({ day, meal }: Slot, cooked: Cooked[], from: Dish[], wish: WeekWish, book: Book): Option[] {
  const today = cooked.filter((one) => one.day === day).map(({ dish }) => dish)
  const before = together(cooked.map(({ dish }) => dish.needs))
  const times = timesOf(cooked)
  return (
    from
      .filter(({ serving }) => serving.meals.includes(meal))
      // Nobody wants the same dish twice in a day, whichever meat it comes with.
      .filter(({ family }) => !today.some((one) => one.family === family))
      .map((dish) => ({
        dish,
        total: billOf(together([before, dish.needs]), book, wish).total_minor,
        times: times.get(dish.family) ?? 0,
        since: sinceOf(dish.family, day, cooked),
        off: offBalance([...today, dish], wish),
      }))
  )
}
/** Every open meal in turn gets the first dish in this order. One that has none stays open. */
function filled(
  open: readonly Slot[],
  chosen: Cooked[],
  from: Dish[],
  wish: WeekWish,
  book: Book,
  by: Order,
) {
  const cooked = [...chosen]
  for (const slot of open) {
    const [best] = options(slot, cooked, from, wish, book).sort(by)
    if (best) cooked.push({ ...slot, dish: best.dish, chosen: false })
  }
  return cooked
}
type Priced = { cooked: Cooked[]; bill: Bill }
/** The week with the most meals, then the most different dishes, then the most even turns. */
function fuller(a: Priced, b: Priced) {
  const count = ({ cooked }: Priced) => {
    const times = [...timesOf(cooked).values()]
    return { meals: cooked.length, dishes: times.length, turns: times.reduce((sum, n) => sum + n * n, 0) }
  }
  const [one, two] = [count(a), count(b)]
  return two.meals - one.meals || two.dishes - one.dishes || one.turns - two.turns
}
/**
 * A dish for every open meal, around the ones already chosen, and one shop for all of them. Where
 * the most varied week is over the budget, dishes are swapped one at a time and the most varied week
 * that fits is taken. The way down never looks at the budget, so more to spend never means fewer
 * different dishes. Where nothing fits, it is the cheapest week of all.
 */
export function weekOf(
  open: readonly Slot[],
  chosen: readonly (Slot & { dish: Choice })[],
  choices: readonly Choice[],
  wish: WeekWish,
  book: Book,
): Planned {
  const from = choices.flatMap((dish) => size(dish, wish, book) ?? [])
  const kept = chosen.flatMap(({ dish, ...slot }) => {
    const one = size(dish, wish, book)
    return one ? [{ ...slot, dish: one, chosen: true }] : []
  })
  const priced = (cooked: Cooked[]): Priced => ({
    cooked,
    bill: billOf(together(cooked.map(({ dish }) => dish.needs)), book, wish),
  })
  const most = wish.budget?.amount_minor ?? Number.POSITIVE_INFINITY
  const within = ({ bill }: Priced) => bill.total_minor <= most
  const first = priced(filled(open, kept, from, wish, book, varied))
  let taken = first
  if (!within(first) && open.length) {
    const down = downFrom(first.cooked, from, wish, book)
    const weeks = [...down, filled(open, kept, from, wish, book, thrifty)].map(priced)
    const [fits] = weeks.filter(within).sort(fuller)
    taken = fits ?? weeks.reduce((a, b) => (b.bill.total_minor < a.bill.total_minor ? b : a))
  }
  const { cooked, bill } = taken
  const set = wish.budget ? against(bill, most) : { left_minor: null, fits: null }
  return {
    courses: cooked.map(({ day, meal, dish }) => ({ day, meal, serving: servingOf(dish) })),
    shop: cooked.length ? { ...bill, ...set } : null,
  }
}
