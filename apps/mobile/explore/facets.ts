import type { Meal } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Alcohol } from '../../../packages/domain/alcohol.ts'
import type { Poison } from '../../../packages/domain/danger.ts'
import type { Strict } from '../../../packages/domain/diet.ts'
import type { Buying } from '../../../packages/domain/halal.ts'
import { addressOf, picker } from './address.ts'
import { picks } from './picks.ts'

/** Every kind of dish Kucino sorts by. A kind is offered only once a recipe is shelved under it. */
export const TYPES = [
  'soup',
  'rice',
  'noodles',
  'salad',
  'snack',
  'bread',
  'pastry',
  'dessert',
  'drink',
] as const
export const MAINS = ['chicken', 'pork', 'beef', 'lamb', 'seafood', 'pasta', 'fruit'] as const
export const SERVED = ['hot', 'cold'] as const
/** "Ready within" limits, in minutes of preparing and cooking together. */
export const TIMES = [15, 30, 60] as const
export type Shelving = {
  type: (typeof TYPES)[number]
  main: (typeof MAINS)[number][]
  served: (typeof SERVED)[number] | null
  /** The owner's pick. It says nothing about any chef. */
  special: boolean
  /** The dish this is another version of, cooked with a different meat. */
  of?: string | undefined
  level: 'easy' | 'medium' | 'hard' | null
  /** Meals the dish suits, from the list the planner uses. Empty when nobody has said. */
  meals?: Meal[]
  /** Preparing and cooking together. Null unless the recipe publishes both. */
  minutes?: number | null
  /** What to buy with care when a dish can be cooked halal. Null when it cannot, or nobody knows. */
  halal?: Buying | null
  /** The strict ways of eating it suits. Left out, nobody knows, and it suits none. */
  suits?: Strict[]
  /** What in it is poisonous until an expert has prepared it. */
  danger?: Poison
  /** Whether its recipe has alcohol in it, and whether it is a drink that was never heated. */
  alcohol?: Alcohol
}
export const FACETS = ['type', 'country', 'meal', 'main', 'diet', 'time', 'level', 'served'] as const
export type Facet = (typeof FACETS)[number]
export type Choice = Record<Facet, Set<string>>
export type Found = Record<Facet, string[]>

// Written by tools/shelves.ts, which validates every field before the build succeeds.
declare const __SHELVES__: Record<string, Shelving>
export const shelves: Record<string, Shelving> = typeof __SHELVES__ === 'undefined' ? {} : __SHELVES__

/** Dishes to look for by diet. Halal is only said where someone has looked at every ingredient. */
export const dietsOf = ({ suits, halal }: { suits?: readonly Strict[] | undefined; halal: boolean }) => [
  ...(halal ? ['halal'] : []),
  ...(suits?.includes('vegetarian') ? ['vegetarian'] : []),
]
/** A quick dish is also ready within every longer limit. An unknown time fits none. */
export const within = (minutes: number | null | undefined) =>
  typeof minutes === 'number' ? TIMES.filter((limit) => minutes <= limit).map(String) : []

/** What a dish can be found under. `special` sits with the kinds of dish. */
export function valuesOf(card: Pick<RecipeCard, 'id' | 'country'>, all = shelves): Found {
  const shelf = all[card.id]
  const special = picks.ids.length ? picks.ids.includes(card.id) : !!shelf?.special
  return {
    type: shelf ? [shelf.type, ...(special ? ['special'] : [])] : [],
    country: [card.country],
    meal: shelf?.meals ?? [],
    main: shelf?.main ?? [],
    diet: dietsOf({ suits: shelf?.suits, halal: !!shelf?.halal }),
    time: within(shelf?.minutes),
    level: shelf?.level ? [shelf.level] : [],
    served: shelf?.served ? [shelf.served] : [],
  }
}
/** Any choice within a group will do, but every group with a choice must agree. */
export function matches(values: Found, choice: Choice) {
  return FACETS.every(
    (facet) => !choice[facet].size || values[facet].some((value) => choice[facet].has(value)),
  )
}
/** Time limits worth offering: a longer one that finds no more dishes would only repeat a shorter one. */
export function limits(found: Found[]) {
  let most = 0
  return TIMES.map(String).filter((limit) => {
    const count = found.filter((values) => values.time.includes(limit)).length
    const more = count > most
    most = Math.max(most, count)
    return more
  })
}
/** How many dishes say nothing for a group, and so can never be found through it. */
export const unsaid = (found: Found[], facet: Facet) => found.filter((values) => !values[facet].length).length
/**
 * Kinds with no recipe yet. They are named in words and never offered as something to choose. A
 * halo-halo is a dessert eaten as a snack, so while Meal offers snacks they are never called missing.
 */
export const missingKinds = (found: Found[]) =>
  TYPES.filter((kind) => !found.some(({ type, meal }) => type.includes(kind) || meal.includes(kind)))

export function readChoice(hash: string): Choice {
  const pick = picker(hash)
  return {
    type: pick('type'),
    country: pick('country'),
    meal: pick('meal'),
    main: pick('main'),
    diet: pick('diet'),
    time: pick('time'),
    level: pick('level'),
    served: pick('served'),
  }
}
export const address = (path: string, choice: Partial<Record<Facet, Iterable<string>>>) =>
  addressOf(
    path,
    FACETS.map((facet) => [facet, choice[facet]] as const),
  )
