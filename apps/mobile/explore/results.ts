import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { halalBadge } from '../halal/mark.ts'
import { dishPhoto } from '../home/deck.ts'
import { BookOpen } from '../icons.ts'
import { photoCard } from '../shell/card.ts'
import { button, el, fill, icon, language, local, picture, t } from '../ui.ts'
import { valueName } from './labels.ts'

export type Entry = { card: RecipeCard; note: string; portions?: string }
export type Shelf = 'all' | 'saved' | 'history'

export function tile({ card, note, portions }: Entry, open: (card: RecipeCard, portions?: string) => void) {
  const photo = dishPhoto(card)
  const image = photo
    ? picture(photo.thumb)
    : card.preview
      ? picture(card.preview.url, '', 'model')
      : icon(BookOpen, 28)
  const node = button('catalog-item', null, () => open(card, portions))
  return photoCard(node, {
    subject: card.id,
    image,
    tone: photo?.tone,
    title: local(card.title),
    note,
    mark: halalBadge(card.id),
  })
}
function emptyShelf(shelf: Shelf) {
  switch (shelf) {
    case 'history':
      return t(
        'No confirmed meals here yet.',
        'Wala pang nakumpirmang luto.',
        'Ancora nessun piatto confermato.',
      )
    case 'saved':
      return t(
        'Nothing saved yet. Tap the bookmark on a recipe.',
        'Wala pang naka-save. Pindutin ang bookmark sa resipe.',
        'Ancora niente. Tocca il segnalibro in una ricetta.',
      )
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
    ? fill(
        t(
          '{kind}: not in the collection yet.',
          '{kind}: wala pa sa koleksiyon.',
          '{kind}: non ancora nella raccolta.',
        ),
        { kind: valueName(kind) },
      )
    : t('Nothing matches.', 'Walang tumugma.', 'Nessun risultato.')
  const label =
    shelf === 'all'
      ? t('Show all dishes', 'Ipakita lahat ng putahe', 'Mostra tutti i piatti')
      : t('Clear search and filters', 'Alisin ang hanap at salaan', 'Azzera ricerca e filtri')
  const out = button('small-action', null, reset, label)
  const text = el('p', 'quiet', message)
  text.setAttribute('role', 'status')
  return el('div', 'nothing', text, out)
}
