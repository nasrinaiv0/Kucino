/** What the server is asked about a week, and when an answer from before still stands for it. */
import type { DayMenu, Meal, PlanRequest, Week, WeekRequest } from '../../../packages/contracts/plan.ts'
import { foodCovers } from '../plan/food.ts'

/** The parts of a plan's request that count for a week. */
type Household = Pick<
  PlanRequest,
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
>
type Asked = {
  days: DayMenu[]
  /** Meals to choose a dish for where a day has none. */
  fill?: readonly Meal[]
  /** Centavos for the whole week, where one was named. */
  budget?: number | null
}
/** Everything but the days comes from what this person already told Kucino. No date is sent. */
export function weekRequest(household: Household, { days, fill = [], budget = null }: Asked): WeekRequest {
  const { adults, kids, origin, locale, avoid, allergies, diet, like, balance, home, prices, meat } =
    household
  return {
    ...{ adults, kids, origin, locale, avoid, allergies, diet, like, balance, prices, meat, days },
    ...(home ? { home } : {}),
    fill: [...fill],
    budget: budget === null ? null : { amount_minor: budget, currency: 'PHP' },
  }
}
const same = (one: DayMenu[], other: DayMenu[]) =>
  one.length === other.length &&
  one.every((menu, at) => {
    const theirs = other[at] ?? {}
    const meals = new Set([...Object.keys(menu), ...Object.keys(theirs)])
    return [...meals].every((meal) => Reflect.get(menu, meal) === Reflect.get(theirs, meal))
  })
/**
 * Offline, the last list is shown again only for the same dishes and people, and only if it
 * already left out everything that must be left out now. New dishes cannot be chosen here.
 */
export function sameWeek({ request }: Week, wanted: WeekRequest) {
  return (
    !wanted.fill.length &&
    request.adults === wanted.adults &&
    request.kids === wanted.kids &&
    same(request.days, wanted.days) &&
    foodCovers(request, wanted)
  )
}
