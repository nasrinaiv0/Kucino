import { type Shelving, shelves } from '../explore/facets.ts'

export const MEATS = ['pork', 'beef', 'chicken', 'lamb'] as const
export type Meat = (typeof MEATS)[number]
export const isMeat = (value: string | null | undefined): value is Meat =>
  MEATS.some((meat) => meat === value)

type Named = { id: string }
type Shelves = Record<string, Shelving>

/** The dish a version belongs to. Most dishes come in one version and are their own. */
export const familyOf = (id: string, all: Shelves = shelves) => all[id]?.of ?? id
const meatOf = (id: string, all: Shelves) => all[id]?.main.find(isMeat)

/** Every meat this dish can be cooked with, or nothing when there is no choice. */
export function versionsOf<Card extends Named>(cards: Card[], id: string, all: Shelves = shelves) {
  const family = familyOf(id, all)
  const kin = cards.filter((card) => familyOf(card.id, all) === family)
  const found = MEATS.flatMap((meat) => {
    const card = kin.find((one) => meatOf(one.id, all) === meat)
    return card ? [{ meat, card }] : []
  })
  return found.length > 1 ? found : []
}
/** This dish, or the version of it that is left where this one is not shown to this person. */
export const standIn = <Card extends Named>(cards: Card[], id: string | undefined, all: Shelves = shelves) =>
  id
    ? (cards.find((card) => card.id === id) ??
      cards.find((card) => familyOf(card.id, all) === familyOf(id, all)) ??
      null)
    : null
/**
 * One card for each dish, in the collection's order. A dish with several versions shows the
 * meat this person chose, then the original, then whatever is left after filtering.
 */
export function gather<Card extends Named>(cards: Card[], wanted: Meat | null, all: Shelves = shelves) {
  const kin = new Map<string, Card[]>()
  for (const card of cards) {
    const family = familyOf(card.id, all)
    kin.set(family, [...(kin.get(family) ?? []), card])
  }
  return [...kin].flatMap(([family, versions]) => {
    const card =
      (wanted && versions.find((one) => meatOf(one.id, all) === wanted)) ??
      versions.find((one) => one.id === family) ??
      versions[0]
    return card ? [card] : []
  })
}
