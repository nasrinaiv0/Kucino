import { soonCaution, warning } from '../diet/sign.ts'
import { readWish } from '../plan/wish.ts'
import { photoCard } from '../shell/card.ts'
import { marksOf } from '../shell/marks.ts'
import { button, type Child, el, picture, t } from '../ui.ts'
import type { Soon } from './dishes.ts'

/** Said in one place, so the shelf and the page of a dish use the same words. */
export const soonName = () => t('Coming soon', 'Malapit na', 'In arrivo')
const from = (dish: Soon, origin: (country: string) => string) => dish.country.map(origin).join(', ')

export function soonCard(dish: Soon, origin: (country: string) => string, hat = true, food = readWish()) {
  const [photo] = dish.photos
  const caution = soonCaution(dish, food)
  const image = photo && picture(photo.thumb)
  if (image) image.loading = 'lazy'
  const node = el('a', 'catalog-item')
  node.href = `#/dish/${dish.id}`
  return photoCard(node, {
    ...{ subject: dish.id, image, tone: photo?.tone, title: dish.name },
    note: caution ? warning(caution) : from(dish, origin),
    marks: marksOf(dish.id, dish.health, hat),
  })
}
/** Enough to look through without a long scroll, and full rows for two, three, four or six in a row. */
const FIRST = 24
type Look = { title?: string; link?: Child; first?: number }
/**
 * Dishes from the menu, under the recipes in 3D: the ones to look forward to, unless told
 * otherwise. The first are finished plates (dishes.ts sorts them).
 */
export function soonShelf(origin: (country: string) => string, look: Look = {}) {
  const { title = soonName(), link = null, first = FIRST } = look
  const grid = el('div', 'collection')
  let all = false
  let shown = ''
  let dishes: readonly Soon[] = []
  let looking = false
  const draw = () => {
    const list = looking || all ? dishes : dishes.slice(0, first)
    more.hidden = !!link || list.length === dishes.length
    root.hidden = !dishes.length
    // The page draws itself again when fresh recipes arrive. Cards that stay keep their place.
    const next = list.map(({ id }) => id).join()
    if (next === shown) return
    shown = next
    const food = readWish()
    grid.replaceChildren(...list.map((dish) => soonCard(dish, origin, true, food)))
  }
  const more = button(
    'small-action',
    null,
    () => {
      const before = grid.childElementCount
      all = true
      draw()
      // The button is gone, so the keyboard goes on with the first dish it brought.
      const next = grid.children[before]
      if (next instanceof HTMLElement) next.focus({ preventScroll: true })
    },
    t('Show all dishes', 'Ipakita lahat ng putahe', 'Mostra tutti i piatti'),
  )
  const root = el('section', 'soon', el('div', 'section-top', el('h2', '', title), link), grid, more)
  return {
    root,
    /** When someone is looking for something, everything that fits is shown at once. */
    show(found: readonly Soon[], searching: boolean) {
      dishes = found
      looking = searching
      draw()
    },
  }
}
