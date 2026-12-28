/**
 * The days of the planner. A day is the phone's own calendar day, written "2026-12-26", so a
 * change of clocks or of time zone never moves a meal to another day. Nothing here touches the
 * page, the clock or the storage.
 */
import { type DayMenu, MEALS, type Meal } from '../../../packages/contracts/plan.ts'
import { isRecord, slug } from '../plan/checks.ts'

/** Dishes by day and meal. A day with nothing planned is not in it. */
export type Dated = Readonly<Record<string, DayMenu>>
export const SPAN = 7

const two = (part: number) => String(part).padStart(2, '0')
export const keyOf = (date: Date) =>
  `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
/** Counted on the calendar and at noon, since a day may have 23 or 25 hours. */
export const daysFrom = (today: Date, count = SPAN) =>
  Array.from(
    { length: count },
    (_, ahead) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + ahead, 12),
  )

/** Only meals and dishes, from anything that claims to be a day. */
function menuOf(value: unknown): DayMenu {
  const menu: DayMenu = {}
  if (!isRecord(value)) return menu
  for (const meal of MEALS) {
    const id = value[meal]
    if (slug(id)) menu[meal] = id
  }
  return menu
}
const filled = (menu: DayMenu) => Object.keys(menu).length > 0
function parsed(raw: string | null): unknown {
  try {
    return JSON.parse(raw ?? 'null')
  } catch {
    return null
  }
}
/** Reads what was kept: this week's days, without what has passed or what this app did not write. */
export function readWeek(raw: string | null, today: Date): Dated {
  const kept = parsed(raw)
  return fromOrder(
    daysFrom(today).map((date) => menuOf(isRecord(kept) ? kept[keyOf(date)] : null)),
    today,
  )
}
/** The week with one meal changed, or with nothing named, that meal open again. */
export function withMeal(week: Dated, day: string, meal: Meal, id: string | null): Dated {
  const { [day]: before, ...others } = week
  const { [meal]: _, ...rest } = before ?? {}
  const menu: DayMenu = id ? { ...rest, [meal]: id } : rest
  return filled(menu) ? { ...others, [day]: menu } : others
}
/** Seven menus from today on. This is all the server is ever told: an order, and no dates. */
export const inOrder = (week: Dated, today: Date): DayMenu[] =>
  daysFrom(today).map((date) => ({ ...week[keyOf(date)] }))
export const fromOrder = (menus: readonly DayMenu[], today: Date): Dated =>
  Object.fromEntries(
    daysFrom(today).flatMap((date, at) => {
      const menu = menus[at]
      return menu && filled(menu) ? [[keyOf(date), menu]] : []
    }),
  )
export const planned = (week: Dated) =>
  Object.values(week).reduce((sum, menu) => sum + Object.keys(menu).length, 0)
/**
 * A week on the screen, with what was changed meanwhile in the planner itself. `base` is the
 * planner as it was when the week began, so only a meal that differs from it was changed.
 */
export function caughtUp(week: Dated, base: Dated, saved: Dated): Dated {
  let next = week
  for (const day of new Set([...Object.keys(base), ...Object.keys(saved)]))
    for (const meal of MEALS) {
      const id = saved[day]?.[meal]
      if (id !== base[day]?.[meal]) next = withMeal(next, day, meal, id ?? null)
    }
  return next
}
export const sameDays = (one: Dated, other: Dated) =>
  [one, other].every((week) =>
    Object.entries(week).every(([day, menu]) =>
      MEALS.every((meal) => menu[meal] === (week === one ? other : one)[day]?.[meal]),
    ),
  )
