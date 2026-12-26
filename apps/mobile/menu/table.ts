import { ArrowRight } from '../icons.ts'
import { backLink } from '../shell/back.ts'
import { photoCard } from '../shell/card.ts'
import type { Page } from '../shell/page.ts'
import { el, icon, picture, t } from '../ui.ts'
import type { Soon } from './dishes.ts'
import { soonCard } from './shelf.ts'

export const TABLE = '#/menu/vegetarian'
export const tableName = () => t('The Vegetarian Table', 'Ang Hapag na Walang Karne', 'La tavola vegetariana')
const said = () =>
  t(
    'Twenty dishes from twenty countries',
    'Dalawampung putahe, dalawampung bansa',
    'Venti piatti da venti Paesi',
  )
/** The dishes that stand for the whole menu. A phone shows the first, a wide screen all of them. */
const COVER = ['moqueca_de_banana', 'palak_paneer', 'tacos_de_hongos', 'pavlova']
const place = ({ table }: Soon) => table ?? 0
export const onTable = (dishes: readonly Soon[]) =>
  dishes.filter((dish) => place(dish) > 0).sort((a, b) => place(a) - place(b))

/** One wide card that opens the menu. */
export function tableCard(dishes: readonly Soon[]) {
  const all = onTable(dishes)
  const chosen = COVER.flatMap((name) => all.find(({ id }) => id === name) ?? [])
  const photos = (chosen.length ? chosen : all.slice(0, 1)).flatMap((dish) => dish.photos[0] ?? [])
  const photo = photos[0]
  if (!photo) return null
  const image = el(
    'span',
    'spread',
    ...photos.map(({ src }) => {
      const one = picture(src)
      one.loading = 'lazy'
      return one
    }),
  )
  const card = el('a', 'table-card')
  card.href = TABLE
  return photoCard(card, {
    ...{ subject: 'vegetarian-table', image, tone: photo.tone, title: tableName(), note: said() },
  })
}
export const tableLink = () => {
  const link = el('a', 'more', t('See all', 'Lahat', 'Vedi tutti'), icon(ArrowRight, 17))
  link.href = TABLE
  return link
}
/** The menu itself, its dishes in the owner's order. */
export function tablePage(dishes: readonly Soon[], origin: (country: string) => string): Page {
  const title = tableName()
  const root = el(
    'main',
    'page table',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', title), el('p', 'place', said())),
      el('div', 'collection', ...onTable(dishes).map((dish) => soonCard(dish, origin))),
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
  return { root, title: `${title} · Kucino` }
}
