import { ranked, type Taste } from '../../packages/calculation/plan.ts'
import type { Basket, Dish, Money, PlanRequest, Sort, Suggestion } from '../../packages/contracts/plan.ts'

/** The plan as it stands, which the next steps are worked out from. */
export type Standing = {
  budget: number
  adults: number
  sort: Sort
  taste: Taste
  /** Every dish that could be cooked for this meal. `shown` is the few on the screen. */
  all: Dish[]
  shown: Dish[]
  /** The one shop for the day, once meals are chosen for it. */
  menu: Pick<Basket, 'fits' | 'total_minor'> | null
  /** Something is at home beyond what every kitchen is taken to have. */
  stocked: boolean
  /** The main food of the best dish and what leaving it out rules out, where dishes would remain. */
  without: { food: string; avoid: string[] } | null
  most: { budget: number; people: number }
}
const OFFERED = 4
/** Budgets are raised to a whole ten pesos, which is how people name one. */
const ROUND = 1000

/** The smallest budget people would name that covers this, or nothing where it passes the most allowed. */
export function covering(total_minor: number, most: number): Money | null {
  const amount_minor = Math.ceil(total_minor / ROUND) * ROUND
  return amount_minor <= most ? { amount_minor, currency: 'PHP' } : null
}
/** The best dish's own day: each meal the budget still covers, with the dish that adds least. */
export const dayOf = (best: Dish): PlanRequest['menu'] =>
  Object.fromEntries(best.day.flatMap((c) => (c.recipeId && c.fits !== 'over' ? [[c.meal, c.recipeId]] : [])))

/**
 * What Kucino offers to do next, the most useful first. A step is here only if taking it
 * would change the plan on the screen. Each carries the change to the request, so the page
 * sends that back and never has to work one out.
 */
export function nextSteps(now: Standing): Suggestion[] {
  const [best] = now.shown
  if (!best) return []
  const order = (dishes: Dish[]) => dishes.map(({ recipeId }) => recipeId).join()
  // Two orders that come out the same are one step, and the first name for it is the one kept.
  const orders = new Set([order(now.shown)])
  const other = (sort: Sort) => {
    const next = order(ranked(now.all, sort, now.taste))
    if (now.sort === sort || orders.has(next)) return false
    orders.add(next)
    return true
  }
  // While the day or every dish is over the budget, a larger budget is the one step that helps,
  // so it is offered alone: what the day costs, or else what the cheapest dish does.
  const short = now.menu?.fits === 'over' || best.fits === 'over'
  if (short) {
    const least = now.menu?.total_minor ?? Math.min(...now.all.map(({ total_minor }) => total_minor))
    const budget = covering(least, now.most.budget)
    return budget && budget.amount_minor > now.budget ? [{ kind: 'budget', change: { budget } }] : []
  }
  const steps: Suggestion[] = []
  const day = dayOf(best)
  if (!now.menu && Object.keys(day).length > 1) steps.push({ kind: 'day', change: { menu: day } })
  if (other('cheapest')) steps.push({ kind: 'cheaper', change: { sort: 'cheapest' } })
  if (now.stocked && other('home')) steps.push({ kind: 'home', change: { sort: 'home' } })
  if (other('value')) steps.push({ kind: 'value', change: { sort: 'value' } })
  if (now.without)
    steps.push({ kind: 'without', food: now.without.food, change: { avoid: now.without.avoid } })
  if (now.adults < now.most.people) steps.push({ kind: 'more', change: { adults: now.adults + 1 } })
  return steps.slice(0, OFFERED)
}
