/** The warning on a dish that does not fit what this person told Kucino. */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { type Caution, cautionLine, cautionOf } from '../facts/caution.ts'
import { Warning } from '../icons.ts'
import type { Soon } from '../menu/dishes.ts'
import type { Food } from '../plan/food.ts'
import { readWish } from '../plan/wish.ts'
import { type Child, el, icon } from '../ui.ts'

type Left = Pick<Food, 'allergies' | 'avoid'>
/** The yellow sign and its reason, such as "Has milk". */
export const warning = (caution: Caution) =>
  el('span', 'caution', icon(Warning, 16), el('span', '', cautionLine(caution)))
/** What a card says under its name: the warning if there is one, or else what it always says. */
export function warned(card: RecipeCard, note: Child, food: Left = readWish()): Child {
  const caution = cautionOf(card, food)
  return caution ? warning(caution) : note
}
/** The same for a dish without a recipe. What it usually holds is all there is to go by. */
export function soonCaution({ contains, may }: Soon, { allergies }: Left = readWish()): Caution | null {
  const among = (found: Soon['contains']) => allergies.filter((name) => found.includes(name))
  const sure = among(contains)
  if (sure.length) return { kind: 'contains', allergens: sure }
  const perhaps = among(may)
  return perhaps.length ? { kind: 'may', allergens: perhaps } : null
}
