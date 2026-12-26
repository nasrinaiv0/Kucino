import { type Balance, MACROS, type Macro, type Macros, type Nutrition } from '../contracts/nutrition.ts'
import { shareOut } from './nutrition.ts'

type Range = Balance['range']
const each = (value: (name: Macro) => number): Record<Macro, number> => ({
  protein: value('protein'),
  carbs: value('carbs'),
  fat: value('fat'),
})
/**
 * The macros of one adult serving of each of these dishes together, set beside the advised
 * ranges. Nothing where a dish has no numbers, or none for a serving: a guess would look exact.
 */
export function macrosOf(dishes: readonly (Nutrition | null)[], range: Range): Macros | null {
  const known = dishes.flatMap((dish) => (dish?.servings ? [dish] : []))
  const [first] = known
  if (!first || known.length < dishes.length) return null
  const grams = each((name) => known.reduce((sum, { amounts }) => sum + amounts[name], 0))
  // One dish keeps the shares its own page shows. They were worked out before rounding.
  const shares = known.length === 1 ? first.shares : shareOut(grams)
  const atLeast = MACROS.filter((name) => known.some((dish) => dish.atLeast.includes(name)))
  const outside = (side: (name: Macro) => boolean) => (atLeast.length ? [] : MACROS.filter(side))
  const low = outside((name) => shares[name] < range[name].min)
  const high = outside((name) => shares[name] > range[name].max)
  return {
    grams,
    energy: known.reduce((sum, { amounts }) => sum + amounts.energy, 0),
    shares,
    state: atLeast.length ? 'partly' : low.length || high.length ? 'off' : 'balanced',
    low,
    high,
    atLeast,
  }
}
/** How far the shares lie outside the advised ranges, in points of percent. Zero is inside all of them. */
export const distance = ({ shares }: Pick<Macros, 'shares'>, range: Range) =>
  MACROS.reduce(
    (sum, name) => sum + Math.max(0, range[name].min - shares[name], shares[name] - range[name].max),
    0,
  )
