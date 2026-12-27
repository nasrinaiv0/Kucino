/** The dishes of this person: planned, loved and cooked. Only what is known, and never a guess. */
import type { History } from '../../../packages/contracts/cooking.ts'
import { MEALS } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { warning } from '../diet/sign.ts'
import { tile } from '../explore/results.ts'
import { cautionOf } from '../facts/caution.ts'
import { ArrowRight, CalendarHeart, CookingPot, type Glyph, Heart } from '../icons.ts'
import { standIn } from '../meats/family.ts'
import { readWish } from '../plan/wish.ts'
import { mealIn } from '../plan/words.ts'
import { entryTo } from '../shell/entry.ts'
import { dishRow } from '../shell/row.ts'
import { type Child, el, fill, icon, t, writing } from '../ui.ts'
import { daysFrom, keyOf } from '../week/days.ts'
import { dayName } from '../week/names.ts'
import { theWeek } from '../week/store.ts'

export type Doing = {
  open: (card: RecipeCard, portions?: string) => void
  origin: (country: string) => string
}
/** The next meals. The planner has the rest. */
const AHEAD = 3
let named = 0

export function part(title: string, ...inside: Child[]) {
  const name = el('h2', '', title)
  name.id = `mine-${named++}`
  const root = el('section', 'mine-part', el('div', 'section-top', name), ...inside)
  root.setAttribute('aria-labelledby', name.id)
  return root
}
/** A part with nothing in it says so, and leads to the one thing that changes that. */
const empty = (title: string, glyph: Glyph, says: string, href: string, leads: string) =>
  part(title, entryTo(href, glyph, says, leads))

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
  const rows = meals.slice(0, AHEAD).map(({ card, day, meal }) => {
    const caution = cautionOf(card, food)
    const note = fill(t('{day}, {meal}', '{day}, {meal}', '{day}, {meal}'), { day, meal })
    return dishRow({ card, note, open: () => open(card), under: caution && warning(caution) })
  })
  const root = part(title, el('div', 'mine', ...rows))
  const more = el('a', 'more', t('See all', 'Lahat', 'Vedi tutti'), icon(ArrowRight, 17))
  more.href = '#/planner'
  root.querySelector('.section-top')?.append(more)
  return root
}
export function lovedPart(kitchen: Kitchen, { open, origin }: Doing) {
  const title = t('Dishes you love', 'Mga putaheng gusto mo', 'Piatti che ami')
  const cards = kitchen.cards.filter(({ id, version }) => kitchen.bookmarked(id, version))
  if (!cards.length)
    return empty(
      title,
      Heart,
      t('Nothing saved yet.', 'Wala pang naka-save.', 'Ancora niente di salvato.'),
      '#/explore',
      t('Explore', 'Tuklasin', 'Esplora'),
    )
  const tiles = cards.map((card) => tile({ card, note: origin(card.country) }, open))
  return part(title, el('div', 'collection', ...tiles))
}
/** Every dish once, as it was cooked last. */
function lastTimes(history: readonly History[]) {
  const last = new Map<string, History>()
  for (const meal of [...history].sort((one, other) => other.completedAt - one.completedAt))
    if (!last.has(meal.recipeId)) last.set(meal.recipeId, meal)
  return [...last.values()]
}
export function cookedPart(kitchen: Kitchen, { open }: Doing) {
  const title = t('Dishes you cooked', 'Mga niluto mo', 'Piatti che hai cucinato')
  const day = new Intl.DateTimeFormat(writing, { day: 'numeric', month: 'long' })
  const rows = lastTimes(kitchen.history).flatMap(({ recipeId, version, actualPortions, completedAt }) => {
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
  if (rows.length) return part(title, el('div', 'mine', ...rows))
  return empty(
    title,
    CookingPot,
    t('Nothing cooked yet.', 'Wala pang naluto.', 'Ancora niente di cucinato.'),
    '#/plan',
    t('What shall we cook?', 'Ano ang lulutuin natin?', 'Cosa cuciniamo?'),
  )
}
