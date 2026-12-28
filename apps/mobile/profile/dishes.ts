/** The dishes of this person: planned, loved and cooked. Only what is known, and never a guess. */
import type { History } from '../../../packages/contracts/cooking.ts'
import { MEALS } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { warning } from '../diet/sign.ts'
import { tile } from '../explore/results.ts'
import { cautionOf } from '../facts/caution.ts'
import { ArrowRight, CalendarHeart, CookingPot, Heart } from '../icons.ts'
import { standIn } from '../meats/family.ts'
import { readWish } from '../plan/wish.ts'
import { mealIn } from '../plan/words.ts'
import { dishRow } from '../shell/row.ts'
import { el, fill, icon, t, writing } from '../ui.ts'
import { daysFrom, keyOf } from '../week/days.ts'
import { dayName } from '../week/names.ts'
import { theWeek } from '../week/store.ts'
import { empty, type Heard, part, rows, unheard } from './part.ts'

export type Doing = {
  open: (card: RecipeCard, portions?: string) => void
  origin: (country: string) => string
}
/** What the two parts that wait for the server are told: what is known, and how to ask again. */
export type Asking = Doing & { heard: Heard; again: () => void }
/** The next meals. The planner has the rest. */
const AHEAD = 3

/** Kept on this device, so it is there at once and without a connection. */
export function weekPart(kitchen: Kitchen, { open }: Doing) {
  const title = t('This week', 'Ngayong linggo', 'Questa settimana')
  const week = theWeek()
  const food = readWish()
  const meals = daysFrom(new Date()).flatMap((date, ahead) =>
    MEALS.flatMap((meal) => {
      const card = standIn(kitchen.cards, week[keyOf(date)]?.[meal])
      return card ? [{ card, day: dayName(date, ahead), meal: mealIn(meal) }] : []
    }),
  )
  if (!meals.length)
    return empty(
      title,
      CalendarHeart,
      t('Nothing planned yet.', 'Wala pang nakaplano.', 'Ancora niente in programma.'),
      '#/planner',
      t('Open planner', 'Buksan ang planner', 'Apri la settimana'),
    )
  const next = meals.slice(0, AHEAD).map(({ card, day, meal }) => {
    const caution = cautionOf(card, food)
    const note = fill(t('{day}, {meal}', '{day}, {meal}', '{day}, {meal}'), { day, meal })
    return dishRow({ card, note, open: () => open(card), under: caution && warning(caution) })
  })
  const more = el('a', 'more', t('See all', 'Lahat', 'Vedi tutti'), icon(ArrowRight, 17))
  more.href = '#/planner'
  // The number only where the rows do not show them all.
  return part({ title, count: meals.length > AHEAD ? meals.length : 0, more }, rows(next))
}
/** A row to swipe sideways. Hearts are kept on this device too, so they show without the server. */
export function lovedPart(kitchen: Kitchen, { open, origin, heard, again }: Asking) {
  const title = t('Dishes you love', 'Mga putaheng gusto mo', 'Piatti che ami')
  const cards = kitchen.cards.filter(({ id, version }) => kitchen.bookmarked(id, version))
  if (cards.length) {
    const tiles = cards.map((card) => el('li', '', tile({ card, note: origin(card.country) }, open)))
    // The number only where the row holds more than a phone shows at once.
    return part({ title, count: cards.length > 2 ? cards.length : 0 }, el('ul', 'me-swipe', ...tiles))
  }
  if (heard !== 'yes') return unheard(title, Heart, heard, again)
  return empty(
    title,
    Heart,
    t('Nothing saved yet.', 'Wala pang naka-save.', 'Ancora niente di salvato.'),
    '#/explore',
    t('Explore', 'Tuklasin', 'Esplora'),
  )
}
/** Every dish once, as it was cooked last. */
function lastTimes(history: readonly History[]) {
  const last = new Map<string, History>()
  for (const meal of [...history].sort((one, other) => other.completedAt - one.completedAt))
    if (!last.has(meal.recipeId)) last.set(meal.recipeId, meal)
  return [...last.values()]
}
export function cookedPart(kitchen: Kitchen, { open, heard, again }: Asking) {
  const title = t('Dishes you cooked', 'Mga niluto mo', 'Piatti che hai cucinato')
  if (heard !== 'yes') return unheard(title, CookingPot, heard, again)
  const day = new Intl.DateTimeFormat(writing, { day: 'numeric', month: 'long' })
  const done = lastTimes(kitchen.history).flatMap(({ recipeId, version, actualPortions, completedAt }) => {
    const card = kitchen.cards.find((one) => one.id === recipeId && one.version === version)
    if (!card) return []
    return dishRow({
      card,
      note: day.format(completedAt),
      // For as many people as last time.
      open: () => open(card, actualPortions),
      does: t('Cook again', 'Lutuin muli', 'Cucina ancora'),
    })
  })
  if (done.length) return part({ title, count: done.length > AHEAD ? done.length : 0 }, rows(done))
  return empty(
    title,
    CookingPot,
    t('Nothing cooked yet.', 'Wala pang naluto.', 'Ancora niente di cucinato.'),
    '#/plan',
    t('What shall we cook?', 'Ano ang lulutuin natin?', 'Cosa cuciniamo?'),
  )
}
