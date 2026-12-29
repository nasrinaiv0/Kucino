/**
 * The red border around an ingredient that holds a food people are allergic to, with its name in
 * words, so that the colour never says it alone. Whoever named their allergies sees only those,
 * and also, in yellow, what an ingredient from some shops may hold. The server says what is in it.
 */
import type { Allergen, Held } from '../../../packages/contracts/nutrition.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { Warning } from '../icons.ts'
import { readWish } from '../plan/wish.ts'
import { el, icon, inSentence, t, writing } from '../ui.ts'
import { allergenWord } from './allergy.ts'
import { cautionLine } from './caution.ts'

const listed = (allergens: Allergen[]) =>
  new Intl.ListFormat(writing, { type: 'unit' }).format(
    allergens.map((name, index) => (index ? inSentence(allergenWord(name)) : allergenWord(name))),
  )
export function heldIn({ contains, may }: Held, allergies: readonly Allergen[]) {
  const among = (found: Allergen[]) => found.filter((name) => allergies.includes(name))
  const [sure, perhaps] = allergies.length ? [among(contains), among(may)] : [contains, []]
  if (sure.length) return { sure: true, allergens: sure }
  return perhaps.length ? { sure: false, allergens: perhaps } : null
}
export const heldBy = (card: RecipeCard | null | undefined, ingredient: string) =>
  card?.ingredients.find(({ ingredientId }) => ingredientId === ingredient)?.held
/** Marks the row, and says why in the last line of what is written in it. */
export function markHeld(row: HTMLElement, words: HTMLElement, held: Held | undefined) {
  const found = held && heldIn(held, readWish().allergies)
  if (!found) return
  const { sure, allergens } = found
  row.classList.add(sure ? 'holds' : 'may-hold')
  const spoken = el('span', 'sr', `${t('Allergen', 'Allergen', 'Allergene')}: `)
  const says = sure ? listed(allergens) : cautionLine({ kind: 'may', allergens })
  words.append(el('span', 'held', icon(Warning, 13), el('span', '', spoken, says)))
}
