import type { Popular } from '../../../packages/contracts/cooking.ts'
import type { Shelving } from '../explore/facets.ts'
import { familyOf } from '../meats/family.ts'

/** What dishes are ranked by: people who love it, who cooked it, and who did both. */
export const MEASURES = ['loved', 'cooked', 'both'] as const
export type Measure = (typeof MEASURES)[number]
/** Three dishes make a ranking. Fewer say nothing about the rest. */
export const SHOWN = 3
export type Ranked<Card> = { card: Card; people: number; place: number }

/** How many people, for the whole dish and not only for this version of it. */
export const peopleFor = (
  popular: readonly Popular[],
  id: string,
  measure: Measure,
  all?: Record<string, Shelving>,
) => popular.find(({ dish }) => dish === familyOf(id, all))?.[measure] ?? 0

/** The first three. Dishes with as many people share a place, and keep the collection's order. */
export function ranking<Card extends { id: string }>(
  popular: readonly Popular[],
  cards: readonly Card[],
  measure: Measure,
  all?: Record<string, Shelving>,
): Ranked<Card>[] {
  const found = cards
    .map((card) => ({ card, people: peopleFor(popular, card.id, measure, all) }))
    .filter(({ people }) => people > 0)
    .sort((a, b) => b.people - a.people)
  if (found.length < SHOWN) return []
  return found.slice(0, SHOWN).map((one) => ({
    ...one,
    place: 1 + found.findIndex(({ people }) => people === one.people),
  }))
}
