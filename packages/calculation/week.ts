import type { Meal, Money, Serving, Shop } from '../contracts/plan.ts'
import { type Candidate, likes, nearer, offBalance, type Sized, servingOf, size, type Wish } from './plan.ts'
import { against, type Book, billOf, together } from './shop.ts'

/** One meal of one day, counted from the first. */
export type Slot = { day: number; meal: Meal }
/** A dish, and the name all its versions share. */
export type Choice = Candidate & { family: string }
export type WeekWish = Omit<Wish, 'budget' | 'meal' | 'sort'> & { budget: Money | null }
export type Planned = {
  courses: (Slot & { serving: Serving })[]
  shop: Shop | null
  /** Where the budget falls short: the week by price alone. Any budget from here on covers a week. */
  least_minor: number
}

type Dish = Sized<Choice>
type Cooked = Slot & { dish: Dish }
/** A dish that could fill one open meal, and what speaks for it. */
type Option = {
  dish: Dish
  /** The one shop for the week so far with this dish in it. */
  total: number
  within: boolean
  times: number
  /** Days to the nearest one it is cooked on, before or after. */
  since: number
  off: number
}
type Order = (a: Option, b: Option) => number

const cheaper: Order = (a, b) => a.total - b.total
/** Different dishes first. What is left equal stays in the order of the collection. */
const varied: Order = (a, b) =>
  Number(b.within) - Number(a.within) ||
  a.times - b.times ||
  nearer(b.since, a.since) ||
  nearer(a.off, b.off) ||
  likes(a.dish, b.dish) ||
  cheaper(a, b)
const thrifty: Order = (a, b) => cheaper(a, b) || varied(a, b)

function options({ day, meal }: Slot, cooked: Cooked[], from: Dish[], wish: WeekWish, book: Book): Option[] {
  const today = cooked.filter((one) => one.day === day).map(({ dish }) => dish)
  const before = together(cooked.map(({ dish }) => dish.needs))
  return (
    from
      .filter(({ serving }) => serving.meals.includes(meal))
      // Nobody wants the same dish twice in a day, whichever meat it comes with.
      .filter(({ family }) => !today.some((one) => one.family === family))
      .map((dish) => {
        const total = billOf(together([before, dish.needs]), book, wish).total_minor
        const same = cooked.filter((one) => one.dish.family === dish.family)
        return {
          dish,
          total,
          within: !wish.budget || total <= wish.budget.amount_minor,
          times: same.length,
          since: Math.min(...same.map((one) => Math.abs(one.day - day))),
          off: offBalance([...today, dish], wish),
        }
      })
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
    if (best) cooked.push({ ...slot, dish: best.dish })
  }
  return { cooked, bill: billOf(together(cooked.map(({ dish }) => dish.needs)), book, wish) }
}
/**
 * A dish for every open meal, around the ones already chosen, and one shop for all of them. Where
 * that comes out over the budget it is worked out again by price alone, and the cheaper week is kept.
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
    return one ? [{ ...slot, dish: one }] : []
  })
  const first = filled(open, kept, from, wish, book, varied)
  const { budget } = wish
  const over = budget !== null && first.bill.total_minor > budget.amount_minor
  const second = over ? filled(open, kept, from, wish, book, thrifty) : first
  const { cooked, bill } = second.bill.total_minor < first.bill.total_minor ? second : first
  const set = budget ? against(bill, budget.amount_minor) : { left_minor: null, fits: null }
  return {
    courses: cooked.map(({ day, meal, dish }) => ({ day, meal, serving: servingOf(dish) })),
    shop: cooked.length ? { ...bill, ...set } : null,
    least_minor: second.bill.total_minor,
  }
}
