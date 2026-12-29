import type { Meal } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { signed } from '../diet/sign.ts'
import { shelves } from '../explore/facets.ts'
import type { Caution } from '../facts/caution.ts'
import { ArrowLeftRight, CookingPot, Trash } from '../icons.ts'
import { mealIn } from '../plan/words.ts'
import { afterClose } from '../shell/after.ts'
import { action, el, icon, local, sheet, t } from '../ui.ts'
import { dishPicture } from './meals.ts'
import { LIGHT } from './names.ts'

type Options = {
  card: RecipeCard
  meal: Meal
  day: string
  caution: Caution | null
  see: () => void
  change: () => void
  remove: () => void
}
/** A meal that is planned, and the three things to do with it. */
export function plannedMeal({ card, meal, day, caution, see, change, remove }: Options) {
  const panel = sheet(local(card.title), 'plan-sheet slot-sheet')
  const then = (next: () => void) => () => afterClose(panel, next)
  const { frame, tone } = dishPicture(card)
  if (tone) frame.style.setProperty('--fill', tone)
  panel.body.append(
    frame,
    el('p', 'slot-when', icon(LIGHT[meal], 20), el('span', '', `${day}, ${mealIn(meal)}`)),
  )
  const sign = signed(shelves[card.id]?.danger, caution, null)
  if (sign) panel.body.append(sign)
  panel.body.append(
    action(t('See recipe', 'Tingnan ang resipe', 'Vedi ricetta'), CookingPot, then(see)),
    el(
      'div',
      'slot-more',
      action(t('Change', 'Palitan', 'Cambia'), ArrowLeftRight, then(change), 'plain'),
      action(t('Remove', 'Alisin', 'Togli'), Trash, then(remove), 'plain'),
    ),
  )
}
