/**
 * What stands between a dish and what this person eats. It repeats what the server says of a
 * dish's allergens and never works anything out. The server leaves such a dish out of its plans
 * by itself; this is for one that was chosen by hand, or before the allergy was known.
 */
import type { Allergen } from '../../../packages/contracts/nutrition.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Food } from '../plan/food.ts'
import { fill, inSentence, local, t, writing } from '../ui.ts'
import { allergenName } from './allergy.ts'

export type Caution =
  | { kind: 'contains' | 'may'; allergens: Allergen[] }
  | { kind: 'without'; foods: string[] }

export function cautionOf(card: RecipeCard, { allergies, avoid }: Pick<Food, 'allergies' | 'avoid'>) {
  const facts = card.facts?.allergens
  const among = (found: Allergen[] = []) => allergies.filter((name) => found.includes(name))
  const contains = among(facts?.contains)
  if (contains.length) return { kind: 'contains', allergens: contains } satisfies Caution
  // A card kept from an older version says nothing of allergens, so nothing is ruled out.
  const may = facts ? among(facts.may) : allergies
  if (may.length) return { kind: 'may', allergens: may } satisfies Caution
  const foods = card.ingredients.filter(({ ingredientId }) => avoid.includes(ingredientId))
  if (!foods.length && !avoid.includes(`dish_${card.id}`)) return null
  return { kind: 'without', foods: [...new Set(foods.map(({ name }) => local(name)))] } satisfies Caution
}
/** "Has milk", in as few words as a card has room for. */
export function cautionLine(caution: Caution) {
  if (caution.kind === 'without' && !caution.foods.length)
    return t('You left this out', 'Inalis mo ito', 'L’hai escluso')
  const names = caution.kind === 'without' ? caution.foods : caution.allergens.map(allergenName)
  const foods = new Intl.ListFormat(writing, { type: 'conjunction' }).format(names.map(inSentence))
  return caution.kind === 'may'
    ? fill(t('May have {foods}', 'Maaaring may {foods}', 'Può avere {foods}'), { foods })
    : fill(t('Has {foods}', 'May {foods}', 'Ha {foods}'), { foods })
}
