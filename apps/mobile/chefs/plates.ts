import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { tile } from '../explore/results.ts'
import type { Soon } from '../menu/dishes.ts'
import { soonCard } from '../menu/shelf.ts'
import { el, link, t } from '../ui.ts'
import type { Chef } from './chefs.ts'
import { platesOf } from './dishes.ts'

export type Menu = {
  /** Each dish once, in the version this person cooks. */
  cards: readonly RecipeCard[]
  soon: readonly Soon[]
  open: (card: RecipeCard) => void
  origin: (country: string) => string
}
/** What the world knows this chef for. Each name is as published and leads to where it was. */
export function knownFor({ known }: Chef) {
  if (!known.length) return null
  return el(
    'section',
    'known',
    el('h2', '', t('Known for', 'Mga sikat na luto', 'Piatti famosi')),
    el('ul', '', ...known.map(({ name, source }) => el('li', '', link(source, name)))),
  )
}
/** The chef's dishes that are on Kucino's menu, or else a few from the chef's country. */
export function plates(chef: Chef, { cards, soon, open, origin }: Menu) {
  const { own, recipes, later } = platesOf(chef, cards, soon)
  const shown = [
    ...recipes.map((card) => tile({ card, note: origin(card.country), hat: own }, open)),
    ...later.map((dish) => soonCard(dish, origin, own)),
  ]
  if (!shown.length) return null
  return el(
    'section',
    'plates',
    el('h2', '', own ? t('Specialties', 'Mga espesyalidad', 'Specialità') : origin(chef.country)),
    el('div', 'collection', ...shown),
  )
}
