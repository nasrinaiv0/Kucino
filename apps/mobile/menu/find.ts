import type { Found } from '../explore/facets.ts'
import type { Soon } from './dishes.ts'

/** What the filters can find a coming dish under. Nobody has said the rest yet. */
export const soonValues = ({ type, country, main }: Soon): Found => ({
  type: type ? [type] : [],
  country,
  main,
  meal: [],
  diet: [],
  time: [],
  level: [],
  served: [],
})
