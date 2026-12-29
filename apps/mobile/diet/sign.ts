/** The warning on a dish that does not fit what this person told Kucino. */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Poison } from '../../../packages/domain/danger.ts'
import { shelves } from '../explore/facets.ts'
import { type Caution, cautionLine, cautionOf } from '../facts/caution.ts'
import { dangerSign } from '../facts/danger.ts'
import { Warning } from '../icons.ts'
import type { Soon } from '../menu/dishes.ts'
import type { Food } from '../plan/food.ts'
import { readWish } from '../plan/wish.ts'
import { type Child, el, icon } from '../ui.ts'

type Left = Pick<Food, 'allergies' | 'avoid'>
/** The yellow sign and its reason, such as "Has milk". */
export const warning = (caution: Caution) =>
  el('span', 'caution', icon(Warning, 16), el('span', '', cautionLine(caution)))
/** Danger comes first, then what this person has to look out for, and `note` only where there is neither. */
export function signed(poison: Poison | undefined, caution: Caution | null, note: Child): Child {
  const own = caution && warning(caution)
  if (!poison) return own ?? note
  return own ? el('span', 'signs', dangerSign(), ' ', own) : dangerSign()
}
/** What a card says under its name: the warnings if there are any, or else what it always says. */
export const warned = (card: RecipeCard, note: Child, food: Left = readWish()): Child =>
  signed(shelves[card.id]?.danger, cautionOf(card, food), note)
/** The same for a dish without a recipe. What it usually holds is all there is to go by. */
export function soonCaution({ contains, may }: Soon, { allergies }: Left = readWish()): Caution | null {
  const among = (found: Soon['contains']) => allergies.filter((name) => found.includes(name))
  const sure = among(contains)
  if (sure.length) return { kind: 'contains', allergens: sure }
  const perhaps = among(may)
  return perhaps.length ? { kind: 'may', allergens: perhaps } : null
}
