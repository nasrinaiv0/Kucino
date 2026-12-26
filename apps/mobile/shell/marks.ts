import { chefBadge } from '../chefs/mark.ts'
import { halalBadge } from '../halal/mark.ts'
import { el } from '../ui.ts'

/**
 * What a card says about its dish in small marks, side by side in the lower corner beside the
 * name and never over the food. `hat` is off on the page of a chef who does not cook the dish.
 */
export function marksOf(dish: string, hat = true) {
  const marks = [hat && chefBadge(dish), halalBadge(dish)]
  return marks.some(Boolean) ? el('span', 'marks', ...marks) : null
}
