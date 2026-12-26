import { photoCard } from '../shell/card.ts'
import { button, el, picture, t } from '../ui.ts'
import type { Soon } from './dishes.ts'

/** Said in one place, so the shelf and the page of a dish use the same words. */
export const soonName = () => t('Coming soon', 'Malapit na', 'In arrivo')
const from = (dish: Soon, origin: (country: string) => string) => dish.country.map(origin).join(', ')

function card(dish: Soon, origin: (country: string) => string) {
  const [photo] = dish.photos
  const image = photo && picture(photo.thumb)
  if (image) image.loading = 'lazy'
  const node = el('a', 'catalog-item')
  node.href = `#/dish/${dish.id}`
  return photoCard(node, {
    ...{ subject: dish.id, image, tone: photo?.tone, title: dish.name },
    note: from(dish, origin),
  })
}
/** Dishes to look forward to, under the recipes. The finished plates show first. */
export function soonShelf(origin: (country: string) => string) {
  const grid = el('div', 'collection')
  let rest: readonly Soon[] = []
  const more = button(
    'small-action',
    null,
    () => {
      const [first] = rest.map((dish) => card(dish, origin))
      if (!first) return
      grid.append(first, ...rest.slice(1).map((dish) => card(dish, origin)))
      more.hidden = true
      // The button is gone, so the keyboard goes on with the first dish it brought.
      first.focus({ preventScroll: true })
    },
    t('Show all dishes', 'Ipakita lahat ng putahe', 'Mostra tutti i piatti'),
  )
  const root = el('section', 'soon', el('h2', '', soonName()), grid, more)
  return {
    root,
    /** When someone is looking for something, everything that fits is shown at once. */
    show(dishes: readonly Soon[], looking: boolean) {
      const first = looking ? dishes : dishes.filter(({ finished }) => finished)
      rest = looking ? [] : dishes.filter(({ finished }) => !finished)
      grid.replaceChildren(...first.map((dish) => card(dish, origin)))
      more.hidden = !rest.length
      root.hidden = !dishes.length
    },
  }
}
