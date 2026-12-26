import { type DayMenu, MEALS } from '../../../packages/contracts/plan.ts'
import { standIn } from '../meats/family.ts'
import type { Dated } from './days.ts'

/**
 * The week as this person sees it. A dish they no longer eat leaves its place open, or gives it
 * to its version with another meat. What is kept does not change, so it comes back with the answer.
 */
export const shownWeek = (week: Dated, cards: { id: string }[]): Dated =>
  Object.fromEntries(
    Object.entries(week).map(([day, menu]): [string, DayMenu] => [
      day,
      Object.fromEntries(
        MEALS.flatMap((meal) => {
          const card = standIn(cards, menu[meal])
          return card ? [[meal, card.id]] : []
        }),
      ),
    ]),
  )
/**
 * What is kept after a new week was made from what is shown: a dish that is only hidden stays
 * where it was, unless its place was given to another.
 */
export const withHidden = (next: Dated, kept: Dated, cards: { id: string }[]): Dated =>
  Object.fromEntries(
    [...new Set([...Object.keys(kept), ...Object.keys(next)])].map((day): [string, DayMenu] => {
      const hidden = Object.entries(kept[day] ?? {}).filter(([, id]) => !standIn(cards, id))
      return [day, { ...Object.fromEntries(hidden), ...next[day] }]
    }),
  )
