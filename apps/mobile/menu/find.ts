import { dietsOf, type Found, within } from '../explore/facets.ts'
import type { Soon } from './dishes.ts'

/** What the filters can find a dish of the menu under. Nobody has said the rest yet. */
export const soonValues = ({ type, country, main, recipe, suits, minutes }: Soon): Found => ({
  type: type ? [type] : [],
  country,
  main,
  meal: [],
  // What a dish without a recipe suits is a guess, good enough to hide it but not to look for it.
  diet: recipe ? dietsOf({ suits, halal: false }) : [],
  time: within(minutes),
  level: [],
  served: [],
})
