import type { Local } from '../../../packages/contracts/recipe.ts'
import type { Photo } from '../gallery/photos.ts'

/** A public figure's factual profile. It never implies they made or endorse a recipe. */
export type Chef = {
  id: string
  name: string
  country: string
  city: string
  summary: Local
  source: string
  focus: string
  photo: Photo
}

// Written by tools/chefs.ts, which validates every field before the build succeeds.
declare const __CHEFS__: Chef[]
export const chefs: readonly Chef[] = typeof __CHEFS__ === 'undefined' ? [] : __CHEFS__
export const chefById = (id: string | undefined) => chefs.find((chef) => chef.id === id)
