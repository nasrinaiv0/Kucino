import type { Local } from '../../../packages/contracts/recipe.ts'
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
  focus: string
  photo: Photo
}

// Written by tools/chefs.ts, which validates every field before the build succeeds.
declare const __CHEFS__: Chef[]
export const chefs: readonly Chef[] = typeof __CHEFS__ === 'undefined' ? [] : __CHEFS__
export const chefById = (id: string | undefined) => chefs.find((chef) => chef.id === id)
