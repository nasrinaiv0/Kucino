/** The dishes of this person: planned, loved and cooked. Only what is known, and never a guess. */

import { MEALS } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { warning } from '../diet/sign.ts'
import { tile } from '../explore/results.ts'
import { cautionOf } from '../facts/caution.ts'
import { ArrowRight, CalendarHeart, Heart } from '../icons.ts'
import { standIn } from '../meats/family.ts'
import { readWish } from '../plan/wish.ts'
import { mealIn } from '../plan/words.ts'
import { partOn } from '../plans/state.ts'
import { dishRow } from '../shell/row.ts'
import { el, fill, icon, t } from '../ui.ts'
import { daysFrom, keyOf } from '../week/days.ts'
import { dayName } from '../week/names.ts'
import { theWeek } from '../week/store.ts'
import { hiddenLine, hiddenWords } from './hidden.ts'
import { empty, type Heard, part, rows, unheard } from './part.ts'

export type Doing = {
  open: (card: RecipeCard, portions?: string) => void
  origin: (country: string) => string
}
/** What the two parts that wait for the server are told: what is known, and how to ask again. */
export type Asking = Doing & { heard: Heard; again: () => void }
/** The next meals. The planner has the rest. */
const AHEAD = 3
/** How far the loved dishes were swiped. Kept while the app is open, so the way back from a dish finds them there. */
let swiped = 0
/** Puts the row of loved dishes where it was left. */
export function swipeBack(within: ParentNode) {
  const row = within.querySelector('.me-swipe')
  if (row) row.scrollLeft = swiped
}
/** The dishes with a heart that this person is shown. */
export const lovedOf = (kitchen: Kitchen) =>
  kitchen.cards.filter(({ id, version }) => kitchen.bookmarked(id, version))
/** How many dishes with a heart are kept and not shown, because of how this person eats now. */
export const lovedHidden = (kitchen: Kitchen) =>
  kitchen.every.filter(({ id, version }) => kitchen.bookmarked(id, version)).length - lovedOf(kitchen).length

/** Kept on this device, so it is there at once and without a connection. */
/** In place of a part the owner switched off: nothing to see, and nothing for a screen reader. */
function gone() {
  const nothing = el('div')
  nothing.hidden = true
  return nothing
}
export function weekPart(kitchen: Kitchen, { open }: Doing) {
  if (!partOn('planner')) return gone()
  const title = t('This week', 'Ngayong linggo', 'Questa settimana')
  const week = theWeek()
  const food = readWish()
  // A meal that is planned and no longer offered to this person is counted, never passed over.
  let hidden = 0
  const meals = daysFrom(new Date()).flatMap((date, ahead) =>
    MEALS.flatMap((meal) => {
      const id = week[keyOf(date)]?.[meal]
      const card = standIn(kitchen.cards, id)
      if (!card && standIn(kitchen.every, id)) hidden += 1
      return card ? [{ card, day: dayName(date, ahead), meal: mealIn(meal) }] : []
    }),
  )
  const leads = t('Open planner', 'Buksan ang planner', 'Apri la settimana')
  if (!meals.length)
    return empty(
      title,
      CalendarHeart,
      hidden
        ? hiddenWords(hidden)
        : t('Nothing planned yet.', 'Wala pang nakaplano.', 'Ancora niente in programma.'),
      '#/planner',
      leads,
    )
  const next = meals.slice(0, AHEAD).map(({ card, day, meal }) => {
    const caution = cautionOf(card, food)
    const note = fill(t('{day}, {meal}', '{day}, {meal}', '{day}, {meal}'), { day, meal })
    return dishRow({ card, note, open: () => open(card), under: caution && warning(caution) })
  })
  const more = el('a', 'more', t('See all', 'Lahat', 'Vedi tutti'), icon(ArrowRight, 17))
  more.href = '#/planner'
  // The number only where the rows do not show them all.
  return part({ title, count: meals.length > AHEAD ? meals.length : 0, more }, rows(next), hiddenLine(hidden))
}
/** A row to swipe sideways. Hearts are kept on this device too, so they show without the server. */
export function lovedPart(kitchen: Kitchen, { open, origin, heard, again }: Asking) {
  if (!partOn('hearts')) return gone()
  const title = t('Dishes you love', 'Mga putaheng gusto mo', 'Piatti che ami')
  const cards = lovedOf(kitchen)
  const hidden = lovedHidden(kitchen)
  if (cards.length) {
    const tiles = cards.map((card) => el('li', '', tile({ card, note: origin(card.country) }, open)))
    const row = el('ul', 'me-swipe', ...tiles)
    const note = () => {
      // A row that was taken off the page says nothing of where it was.
      if (row.isConnected) swiped = row.scrollLeft
    }
    row.addEventListener('scroll', note, { passive: true })
    // The number only where the row holds more than a phone shows at once.
    return part({ title, count: cards.length > 2 ? cards.length : 0 }, row, hiddenLine(hidden))
  }
  if (heard !== 'yes' && !hidden) return unheard(title, Heart, heard, again)
  return empty(
    title,
    Heart,
    hidden
      ? hiddenWords(hidden)
      : t('Nothing saved yet.', 'Wala pang naka-save.', 'Ancora niente di salvato.'),
    '#/explore',
    t('Explore', 'Tuklasin', 'Esplora'),
  )
}
