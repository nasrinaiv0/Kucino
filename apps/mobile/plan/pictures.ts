/** Foods by their picture and their name in the collection, for someone who would rather not read. */
import type { Allergen } from '../../../packages/contracts/nutrition.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { foodOf } from '../../../packages/domain/foods.ts'
import { valueName } from '../explore/labels.ts'
import { allergenName } from '../facts/allergy.ts'
import {
  Celery,
  Coconut,
  Egg,
  Fish,
  type Glyph,
  Grapes,
  Lupin,
  Milk,
  Mustard,
  Nut,
  Peanut,
  Sesame,
  Shrimp,
  SoyPod,
  Wheat,
} from '../icons.ts'
import { familyOf } from '../meats/family.ts'
import { local, t } from '../ui.ts'

export const MARKS: Record<Allergen, Glyph> = {
  milk: Milk,
  egg: Egg,
  fish: Fish,
  shrimp: Shrimp,
  peanut: Peanut,
  nut: Nut,
  soy: SoyPod,
  wheat: Wheat,
  sesame: Sesame,
  coconut: Coconut,
  celery: Celery,
  mustard: Mustard,
  lupin: Lupin,
  // Most people meet sulphites in wine and in dried grapes.
  sulphites: Grapes,
}
/** What people call a favourite. A recipe is more exact: it says "Beef chuck". */
export function foodName(id: string): string | null {
  switch (id) {
    case 'chicken':
    case 'beef':
    case 'pork':
    case 'lamb':
    case 'pasta':
      return valueName(id)
    case 'shrimp':
      return t('Shrimp', 'Hipon', 'Gamberi')
    case 'peanuts':
      return allergenName('peanut')
    case 'rice':
      return t('Rice', 'Kanin', 'Riso')
    default:
      return null
  }
}
export type Shown = { name: string; url: string | null }
/** Finds a favourite, an ingredient or a whole dish. Nothing where the collection has none of it. */
export function shownIn(cards: readonly RecipeCard[]) {
  const ingredient = (id: string): Shown | null => {
    for (const card of cards) {
      const at = card.ingredients.findIndex((line) => line.ingredientId === id)
      const line = card.ingredients[at]
      if (line) return { name: local(line.name), url: card.thumbnails[at]?.url ?? null }
    }
    return null
  }
  return (id: string): Shown | null => {
    if (!id.startsWith('dish_')) {
      const found = ingredient(foodOf(id)?.ids[0] ?? id)
      return found && { ...found, name: foodName(id) ?? found.name }
    }
    const dish = id.slice(5)
    // A favourite dish is named by what its versions share, which need not be a card itself.
    const card = cards.find((one) => one.id === dish) ?? cards.find((one) => familyOf(one.id) === dish)
    return card ? { name: local(card.title), url: card.preview?.url ?? null } : null
  }
}
export type Find = ReturnType<typeof shownIn>
