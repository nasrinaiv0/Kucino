import type { Popular } from '../../../packages/contracts/cooking.ts'
import { CookingPot, Heart } from '../icons.ts'
import { el, fill, icon, t, writing } from '../ui.ts'
import { type Measure, peopleFor } from './ranking.ts'

const SMALL = 13
const GLYPHS = { loved: [Heart], cooked: [CookingPot], both: [CookingPot, Heart] } as const
/** Short, so that a long number never pushes a name away: 1,234 is 1.2K. */
const short = (people: number) =>
  new Intl.NumberFormat(writing, { notation: 'compact', maximumFractionDigits: 1 }).format(people)

/** In words, for those who hear it instead of seeing the icon. The number is the one shown, so that it can be asked for aloud. */
export function spoken(measure: Measure, people: number) {
  const count = short(people)
  switch (measure) {
    case 'loved':
      return fill(t('Hearts: {count}', 'Mga puso: {count}', 'Cuori: {count}'), { count })
    case 'cooked':
      return fill(
        t(
          'People who cooked it: {count}',
          'Mga nagluto nito: {count}',
          'Persone che l’hanno cucinato: {count}',
        ),
        { count },
      )
    case 'both':
      return fill(
        t(
          'People who cooked it and love it: {count}',
          'Mga nagluto at nagustuhan ito: {count}',
          'Persone che l’hanno cucinato e lo amano: {count}',
        ),
        { count },
      )
  }
}
export const count = (people: number) => {
  const number = el('span', 'people-count', short(people))
  number.setAttribute('aria-hidden', 'true')
  return number
}
/** An icon and how many people, or nothing while there are too few to say. */
export function tally(popular: readonly Popular[], id: string, measure: Measure) {
  const people = peopleFor(popular, id, measure)
  if (!people) return null
  return el(
    'span',
    'people',
    ...GLYPHS[measure].map((glyph) => icon(glyph, SMALL)),
    count(people),
    el('span', 'sr', spoken(measure, people)),
  )
}
