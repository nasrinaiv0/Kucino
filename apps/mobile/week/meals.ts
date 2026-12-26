import type { Meal } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { type Caution, cautionLine } from '../facts/caution.ts'
import { dishFace } from '../home/face.ts'
import { Plus, Warning } from '../icons.ts'
import { mealIn, mealName } from '../plan/words.ts'
import { melting } from '../shell/card.ts'
import { button, el, fill, icon, local, t } from '../ui.ts'
import { LIGHT } from './names.ts'

const MARK = 16
/** A dish as a picture on its own colour, with nothing written yet. */
export function dishPicture(card: RecipeCard) {
  const look = dishFace(card)
  for (const image of [look?.behind, look?.image]) if (image) image.loading = 'lazy'
  return { frame: melting(look?.image, look?.behind), tone: look?.tone }
}
export const warning = (caution: Caution) =>
  el('span', 'caution', icon(Warning, MARK), el('span', '', cautionLine(caution)))

/** One meal of a day: the dish that is planned, or a plus. */
export function mealCard(meal: Meal, card: RecipeCard | null, caution: Caution | null, open: () => void) {
  const name = el('small', '', icon(LIGHT[meal], MARK), el('span', '', mealName(meal)))
  if (!card) {
    const add = fill(t('Add {meal}', 'Magdagdag ng {meal}', 'Aggiungi {meal}'), { meal: mealIn(meal) })
    return button('meal open', add, open, icon(Plus, 26), name)
  }
  const { frame, tone } = dishPicture(card)
  frame.dataset.subject = card.id
  const node = button(
    'meal photo-card',
    null,
    open,
    frame,
    name,
    ' ',
    el('strong', '', local(card.title)),
    ' ',
    caution && warning(caution),
  )
  if (tone) node.style.setProperty('--tone', tone)
  return node
}
