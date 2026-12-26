import type { Meal } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { shelves } from '../explore/facets.ts'
import { cautionOf } from '../facts/caution.ts'
import { Check } from '../icons.ts'
import type { Food } from '../plan/food.ts'
import { button, el, icon, local, pressed, sheet, t, tn } from '../ui.ts'
import { dishPicture } from './meals.ts'

type Options = {
  /** Each dish once, in the version this person cooks. */
  cards: readonly RecipeCard[]
  meal: Meal
  title: string
  food: Pick<Food, 'allergies' | 'avoid'>
  /** The dish planned now, if any. */
  now: string | null
  choose: (recipeId: string) => void
}
/** Every dish there is to choose from, as pictures. A tap chooses, and the sheet goes away. */
export function chooseDish({ cards, meal, title, food, now, choose }: Options) {
  let chosen: string | null = null
  const panel = sheet(title, 'plan-sheet pick-sheet', () => {
    if (chosen && chosen !== now) choose(chosen)
  })
  const tile = (card: RecipeCard) => {
    const { frame, tone } = dishPicture(card)
    const node = button(
      'photo-card pick',
      null,
      () => {
        chosen = card.id
        panel.close()
      },
      frame,
      el('strong', '', local(card.title)),
      el('span', 'pick-tick', icon(Check, 24)),
    )
    if (tone) node.style.setProperty('--tone', tone)
    pressed(node, card.id === now)
    return node
  }
  const fit = cards.filter((card) => !cautionOf(card, food))
  const suits = fit.filter(({ id }) => shelves[id]?.meals?.includes(meal))
  const others = fit.filter((card) => !suits.includes(card))
  const out = cards.length - fit.length
  const group = (dishes: RecipeCard[]) => el('div', 'pick-grid', ...dishes.map(tile))
  const parts = [
    suits.length > 0 && group(suits),
    suits.length > 0 &&
      others.length > 0 &&
      el('h3', '', t('Other dishes', 'Iba pang putahe', 'Altri piatti')),
    others.length > 0 && group(others),
    out > 0 &&
      el(
        'p',
        'quiet',
        tn(
          out,
          [
            '{n} dish is not shown. You do not eat it.',
            '{n} putahe ang hindi ipinakita. Hindi mo ito kinakain.',
            '{n} piatto non è mostrato. Non lo mangi.',
          ],
          [
            '{n} dishes are not shown. You do not eat them.',
            '{n} putahe ang hindi ipinakita. Hindi mo kinakain ang mga ito.',
            '{n} piatti non sono mostrati. Non li mangi.',
          ],
        ),
      ),
  ]
  for (const part of parts) if (part) panel.body.append(part)
}
