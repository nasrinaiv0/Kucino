import { chefBadge } from '../chefs/mark.ts'
import { shelves } from '../explore/facets.ts'
import { alcoholBadge } from '../facts/danger.ts'
import { halalBadge } from '../halal/mark.ts'
import { healthBadge } from '../health/ring.ts'
import { partOn } from '../plans/state.ts'
import { el } from '../ui.ts'

/**
 * What a card says about its dish in small marks, side by side in the lower corner beside the
 * name and never over the food. `score` is how healthy it is, where that could be worked out.
 * `hat` is off on the page of a chef who does not cook the dish.
 */
export function marksOf(
  dish: string,
  score: number | undefined,
  hat = true,
  alcohol = shelves[dish]?.alcohol,
) {
  const marks = [
    hat && chefBadge(dish),
    halalBadge(dish),
    alcoholBadge(alcohol),
    score && partOn('healthRing') ? healthBadge(score) : null,
  ]
  return marks.some(Boolean) ? el('span', 'marks', ...marks) : null
}
