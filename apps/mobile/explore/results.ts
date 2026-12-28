import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { warned } from '../diet/sign.ts'
import { dishFace } from '../home/face.ts'
import { BookOpen } from '../icons.ts'
import { readWish } from '../plan/wish.ts'
import { photoCard } from '../shell/card.ts'
import { marksOf } from '../shell/marks.ts'
import { button, type Child, el, fill, icon, inSentence, language, local, t } from '../ui.ts'
import { valueName } from './labels.ts'

export type Entry = { card: RecipeCard; note: Child; portions?: string; hat?: boolean }
export type Shelf = 'all' | 'saved' | 'history'

export function tile(
  { card, note, portions, hat }: Entry,
  open: (card: RecipeCard, portions?: string) => void,
  food = readWish(),
) {
  const look = dishFace(card)
  if (look) look.image.loading = 'lazy'
  const node = button('catalog-item', null, () => open(card, portions))
  return photoCard(node, {
    subject: card.id,
    image: look?.image ?? icon(BookOpen, 28),
    behind: look?.behind,
    tone: look?.tone,
    title: local(card.title),
    note: warned(card, note, food),
    marks: marksOf(card.id, card.facts?.health?.score, hat),
  })
}
function emptyShelf(shelf: Shelf) {
  switch (shelf) {
    case 'history':
      return t('Nothing cooked yet.', 'Wala pang naluto.', 'Ancora niente di cucinato.')
    case 'saved':
      return t('Nothing saved yet.', 'Wala pang naka-save.', 'Ancora niente di salvato.')
    default:
      return t('No recipes here yet.', 'Wala pang resipe rito.', 'Ancora nessuna ricetta.')
  }
}
type Nothing = {
  shelf: Shelf
  /** What was typed in the search field, in lower case. */
  words: string
  /** Whether a search or a filter is hiding what this shelf holds. */
  narrowed: boolean
  /** Kinds of dish with no recipe, in case one of them is what was typed. */
  missing: readonly string[]
  /** The one way out: shows everything on this shelf again. */
  reset: () => void
}
/** Says why the list is empty, and gives one way back when a search or filter caused it. */
export function nothing({ shelf, words, narrowed, missing, reset }: Nothing) {
  if (!narrowed) return el('p', 'quiet nothing', emptyShelf(shelf))
  // Someone who typed "pastry" is told there are none, not that their search was wrong.
  const kind =
    words.length > 2 &&
    missing.find((one) => words.includes(one) || valueName(one).toLocaleLowerCase(language).includes(words))
  const message = kind
    ? fill(t('No {kind} yet.', 'Wala pang {kind}.', 'Ancora niente {kind}.'), {
        kind: inSentence(valueName(kind)),
      })
    : t('Nothing matches.', 'Walang tumugma.', 'Nessun risultato.')
  const label =
    shelf === 'all'
      ? t('Show all dishes', 'Ipakita lahat ng putahe', 'Mostra tutti i piatti')
      : t('Show everything', 'Ipakita lahat', 'Mostra tutto')
  const out = button('small-action', null, reset, label)
  const text = el('p', 'quiet', message)
  text.setAttribute('role', 'status')
  return el('div', 'nothing', text, out)
}
