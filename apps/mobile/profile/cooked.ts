/** The dishes this person cooked: the last few at a glance, and the rest when asked for. */
import type { History } from '../../../packages/contracts/cooking.ts'
import type { Kitchen } from '../data.ts'
import { warning } from '../diet/sign.ts'
import { cautionOf } from '../facts/caution.ts'
import { CookingPot } from '../icons.ts'
import { readWish } from '../plan/wish.ts'
import { dishRow } from '../shell/row.ts'
import { button, t, writing } from '../ui.ts'
import type { Asking } from './dishes.ts'
import { unfit } from './hidden.ts'
import { empty, part, rows, unheard } from './part.ts'

/** As many as are shown before "Show all". The list can hold a year of cooking. */
export const FIRST = 5
/** Kept while the app is open, so the way back from the ninth dish finds the ninth dish. */
let all = false
export const allShown = () => all

/**
 * Every dish once, as it was cooked last. What was cooked is history: a dish stays in it when
 * how this person eats has changed since. `open` says whether it is still offered to them.
 */
export function cookedOf(kitchen: Kitchen) {
  const last = new Map<string, History>()
  for (const meal of [...kitchen.history].sort((one, other) => other.completedAt - one.completedAt))
    if (!last.has(meal.recipeId)) last.set(meal.recipeId, meal)
  return [...last.values()].flatMap((meal) => {
    const is = (one: { id: string; version: string }) =>
      one.id === meal.recipeId && one.version === meal.version
    const card = kitchen.every.find(is)
    return card ? [{ card, meal, open: kitchen.cards.some(is) }] : []
  })
}
/** `shown` is called once the rest stands on the page. */
export function cookedPart(kitchen: Kitchen, { open, heard, again }: Asking, shown: () => void) {
  const title = t('Dishes you cooked', 'Mga niluto mo', 'Piatti che hai cucinato')
  const cooked = cookedOf(kitchen)
  // What is known is shown, whatever the server says now.
  if (!cooked.length) {
    if (heard !== 'yes') return unheard(title, CookingPot, heard, again)
    return empty(
      title,
      CookingPot,
      t('Nothing cooked yet.', 'Wala pang naluto.', 'Ancora niente di cucinato.'),
      '#/plan',
      t('What shall we cook?', 'Ano ang lulutuin natin?', 'Cosa cuciniamo?'),
    )
  }
  const day = new Intl.DateTimeFormat(writing, { day: 'numeric', month: 'long' })
  const food = readWish()
  const done = (all ? cooked : cooked.slice(0, FIRST)).map(({ card, meal, open: offered }) => {
    const note = day.format(meal.completedAt)
    // It was cooked, so it is shown. It is not offered again, and the row says why.
    if (!offered) return dishRow({ card, note, under: unfit() })
    const caution = cautionOf(card, food)
    return dishRow({
      card,
      note,
      // For as many people as last time.
      open: () => open(card, meal.actualPortions),
      under: caution && warning(caution),
      does: t('Cook again', 'Lutuin muli', 'Cucina ancora'),
    })
  })
  const more =
    cooked.length > done.length
      ? button(
          'more',
          null,
          () => {
            all = true
            shown()
          },
          t('Show all', 'Ipakita lahat', 'Mostra tutti'),
        )
      : undefined
  // The number only where the first rows are not all of them.
  return part({ title, count: cooked.length > FIRST ? cooked.length : 0, more }, rows(done))
}
