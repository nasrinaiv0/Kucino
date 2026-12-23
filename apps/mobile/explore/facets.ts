import type { RecipeCard } from '../../../packages/contracts/scene.ts'

export const TYPES = ['soup', 'rice', 'noodles', 'dessert'] as const
export const MAINS = ['chicken', 'pork', 'beef', 'lamb', 'seafood', 'pasta', 'fruit'] as const
export const SERVED = ['hot', 'cold'] as const
export type Shelving = {
  type: (typeof TYPES)[number]
  main: (typeof MAINS)[number][]
  served: (typeof SERVED)[number] | null
  /** The owner's pick. It says nothing about any chef. */
  special: boolean
  /** The dish this is another version of, cooked with a different meat. */
  of?: string | undefined
  level: 'easy' | 'medium' | 'hard' | null
}
export const FACETS = ['type', 'country', 'main', 'level', 'served'] as const
export type Facet = (typeof FACETS)[number]
export type Choice = Record<Facet, Set<string>>

// Written by tools/shelves.ts, which validates every field before the build succeeds.
declare const __SHELVES__: Record<string, Shelving>
export const shelves: Record<string, Shelving> = typeof __SHELVES__ === 'undefined' ? {} : __SHELVES__

/** What a dish can be found under. `special` sits with the kinds of dish. */
export function valuesOf(card: Pick<RecipeCard, 'id' | 'country'>, all = shelves): Record<Facet, string[]> {
  const shelf = all[card.id]
  return {
    type: shelf ? [shelf.type, ...(shelf.special ? ['special'] : [])] : [],
    country: [card.country],
    main: shelf?.main ?? [],
    level: shelf?.level ? [shelf.level] : [],
    served: shelf?.served ? [shelf.served] : [],
  }
}
/** Any choice within a group will do, but every group with a choice must agree. */
export function matches(values: Record<Facet, string[]>, choice: Choice) {
  return FACETS.every(
    (facet) => !choice[facet].size || values[facet].some((value) => choice[facet].has(value)),
  )
}
/** Filters live in the address, so a filtered view can be shared or returned to. */
export function readChoice(hash: string): Choice {
  const query = new URLSearchParams(hash.split('?')[1] ?? '')
  const pick = (facet: Facet) =>
    new Set((query.get(facet) ?? '').split(',').filter((value) => /^[a-z]{2,12}$/i.test(value)))
  return {
    type: pick('type'),
    country: pick('country'),
    main: pick('main'),
    level: pick('level'),
    served: pick('served'),
  }
}
export function address(path: string, choice: Partial<Record<Facet, Iterable<string>>>) {
  const parts = FACETS.flatMap((facet) => {
    const values = [...(choice[facet] ?? [])]
    return values.length ? [`${facet}=${values.join(',')}`] : []
  })
  return parts.length ? `${path}?${parts.join('&')}` : path
}
