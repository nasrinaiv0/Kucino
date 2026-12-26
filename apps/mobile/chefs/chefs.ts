import type { Local } from '../../../packages/contracts/recipe.ts'
import { addressOf, picker } from '../explore/address.ts'
import type { Photo } from '../gallery/photos.ts'

export const CUISINES = [
  'american',
  'brazilian',
  'british',
  'filipino',
  'french',
  'indian',
  'italian',
  'japanese',
  'mediterranean',
  'modern',
  'peruvian',
  'spanish',
] as const
export type Cuisine = (typeof CUISINES)[number]
/** A public figure's factual profile. It never implies they made or endorse a recipe. */
export type Chef = {
  id: string
  name: string
  country: string
  city: string
  /** What the chef is best known for cooking. */
  cuisines: Cuisine[]
  summary: Local
  source: string
  /** Dishes the world knows this chef for, as published, each with where to read about it. */
  known: { name: string; source: string }[]
  /** Dishes on Kucino's menu that this chef has published a recipe for or cooked on television. */
  dishes: string[]
  focus: string
  photo: Photo
}

// Written by tools/chefs.ts, which validates every field before the build succeeds.
declare const __CHEFS__: Chef[]
export const chefs: readonly Chef[] = typeof __CHEFS__ === 'undefined' ? [] : __CHEFS__
export const chefById = (id: string | undefined) => chefs.find((chef) => chef.id === id)
export const chefPath = (id: string) => `#/chefs/${id}`

/** What the chefs can be narrowed by: where a chef works, and what they are known for cooking. */
export type ChefChoice = { country: Set<string>; cooking: Set<string> }
/** Any choice within a group will do, but both groups must agree. */
export const suits = (chef: { country: string; cuisines: readonly Cuisine[] }, choice: ChefChoice) =>
  (!choice.country.size || choice.country.has(chef.country)) &&
  (!choice.cooking.size || chef.cuisines.some((cuisine) => choice.cooking.has(cuisine)))
export function readChefChoice(hash: string): ChefChoice {
  const pick = picker(hash)
  return { country: pick('country'), cooking: pick('cooking') }
}
export const chefAddress = (choice: ChefChoice) =>
  addressOf('#/chefs', [
    ['country', choice.country],
    ['cooking', choice.cooking],
  ])
