import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { dishFace } from '../home/face.ts'
import { ChevronRight } from '../icons.ts'
import { button, type Child, el, icon, local } from '../ui.ts'

type Row = {
  card: RecipeCard
  /** The small line over the name: when, or why the dish is here. */
  note: string
  /** Nothing where the dish is only shown: a line of what was, with nothing to press. */
  open?: () => void
  /** Something that must be known about it, under the name. */
  under?: Child
  /** What a tap does, where it is more than opening the dish. */
  does?: string
}
/** A dish as one row: a small picture, a line about it, and its name. */
export function dishRow({ card, note, open, under, does }: Row) {
  const look = dishFace(card, 'small')
  const photo = el('span', 'row-photo box', look?.image)
  if (look?.tone) photo.style.setProperty('--tone', look.tone)
  if (look) look.image.loading = 'lazy'
  photo.dataset.subject = card.id
  const text = el(
    'span',
    'row-text',
    el('small', '', note),
    ' ',
    el('strong', '', local(card.title)),
    ' ',
    under,
  )
  if (!open) return el('div', 'row row-still', photo, text)
  const onward = does ? [' ', el('span', 'row-does', does)] : [icon(ChevronRight, 18)]
  return button('row', null, open, photo, text, ...onward)
}
