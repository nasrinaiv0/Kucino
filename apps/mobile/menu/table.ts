import { dishCount } from '../explore/labels.ts'
import { ArrowRight } from '../icons.ts'
import { backLink } from '../shell/back.ts'
import { photoCard } from '../shell/card.ts'
import type { Page } from '../shell/page.ts'
import { button, el, icon, picture, t } from '../ui.ts'
import { type Book, bookAt, bookPath, books, inBook } from './books.ts'
import type { Soon } from './dishes.ts'
import { soonCard } from './shelf.ts'

export const bookName = (book: Book) =>
  book === 'europe'
    ? t('The European Table', 'Ang Hapag ng Europa', 'La tavola europea')
    : t('The Vegetarian Table', 'Ang Hapag na Walang Karne', 'La tavola vegetariana')

/** One wide card that opens a menu. A phone shows its first picture, a wide screen all of them. */
export function bookCard(book: Book, dishes: readonly Soon[]) {
  const all = inBook(dishes, book)
  const chosen = books[book].cover.flatMap((name) => all.find(({ id }) => id === name) ?? [])
  const photos = (chosen.length ? chosen : all.slice(0, 1)).flatMap((dish) => dish.photos[0] ?? [])
  const photo = photos[0]
  if (!photo) return null
  const image = el(
    'span',
    'covers',
    ...photos.map(({ src }) => {
      const one = picture(src)
      one.loading = 'lazy'
      return one
    }),
  )
  const card = el('a', 'table-card')
  card.href = bookPath(book)
  return photoCard(card, {
    ...{
      subject: `${book}-table`,
      image,
      tone: photo.tone,
      title: bookName(book),
      note: dishCount(all.length),
    },
  })
}
/** The place of a card that is still on its way. */
export function bookGhost() {
  const card = el('div', 'table-card ghost')
  card.setAttribute('aria-hidden', 'true')
  return photoCard(card, { subject: '', image: null, tone: undefined, title: '\u00a0', note: '\u00a0' })
}
export const bookLink = (book: Book) => {
  const link = el('a', 'more', t('See all', 'Lahat', 'Vedi tutti'), icon(ArrowRight, 17))
  link.href = bookPath(book)
  return link
}
type Around = {
  origin: (country: string) => string
  /** Another region is shown now, at this address. */
  moved: (address: string) => void
  /** Asks for the dishes once more. */
  again: () => void
}
/** How a large menu is split. Fetched only when such a menu is opened. */
type Split = typeof import('./regions.ts').regionPages
/** Without it, as when the connection is gone, a menu is shown as one long list. */
export async function splitter(id: string | undefined): Promise<Split | null> {
  if (!books[bookAt(id)].regions.length) return null
  return import('./regions.ts').then(
    ({ regionPages }) => regionPages,
    () => null,
  )
}
/** The menu itself, its dishes in the owner's order: all of them, or one region at a time. */
export function bookPage(
  book: Book,
  region: string | undefined,
  dishes: readonly Soon[],
  split: Split | null,
  { origin, moved, again }: Around,
): Page {
  const title = bookName(book)
  const all = inBook(dishes, book)
  const pages = all.length && split ? split(book, region, all, origin, moved) : null
  const missing = () =>
    el(
      'div',
      'nothing',
      el(
        'p',
        'quiet',
        t('No connection. Try again.', 'Walang koneksyon. Subukan ulit.', 'Nessuna connessione. Riprova.'),
      ),
      button('small-action', null, again, t('Try again', 'Subukan ulit', 'Riprova')),
    )
  const root = el(
    'main',
    'page table',
    el(
      'div',
      'page-scroll',
      el(
        'header',
        'page-head',
        el('h1', '', title),
        all.length > 0 && el('p', 'place', dishCount(all.length)),
      ),
      ...(pages?.parts ?? [
        all.length ? el('div', 'collection', ...all.map((dish) => soonCard(dish, origin))) : missing(),
      ]),
      book === 'vegetarian' &&
        el(
          'p',
          'fine',
          t(
            'For cheese, look for “vegetarian” on the label.',
            'Sa keso, hanapin ang “vegetarian” sa label.',
            'Per i formaggi, cerca “vegetariano” sull’etichetta.',
          ),
        ),
    ),
    backLink('#/explore', t('Explore', 'Tuklasin', 'Esplora')),
  )
  return { root, title: `${title} · Kucino`, ...(pages && { attached: pages.attached }) }
}
