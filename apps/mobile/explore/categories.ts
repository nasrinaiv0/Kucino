import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { dishPhoto } from '../home/deck.ts'
import { gather } from '../meats/family.ts'
import type { Soon } from '../menu/dishes.ts'
import { el, picture, t } from '../ui.ts'
import { address, type Choice, TYPES, valuesOf } from './facets.ts'
import { valueName } from './labels.ts'

/**
 * Round photo links for each kind of dish, the owner's specials first. A kind with no recipe
 * takes its photo from a dish that is coming soon. One with neither has no link here: the filter
 * sheet names those in words instead.
 */
export function categories(all: RecipeCard[], choice?: Choice, soon: readonly Soon[] = []) {
  const cards = gather(all, null)
  const links = new Map<string, HTMLAnchorElement>()
  const taken = new Set<string>()
  const items = ['special', ...TYPES].flatMap((type) => {
    const dishes = cards.filter((card) => valuesOf(card).type.includes(type))
    // Each circle shows a different dish while there are enough to go round.
    const face = dishes.find((card) => !taken.has(card.id)) ?? dishes[0]
    const later = soon.find((dish) => dish.type === type && dish.finished)
    if (!face && !later) return []
    if (face) taken.add(face.id)
    const photo = face ? dishPhoto(face) : later?.photos[0]
    const item = el(
      'a',
      'category',
      el('span', 'category-photo', photo && picture(photo.thumb)),
      el('span', '', valueName(type)),
    )
    links.set(type, item)
    return [el('li', '', item)]
  })
  const root = el('ul', 'categories', ...items)
  root.setAttribute('aria-label', t('Categories', 'Mga kategorya', 'Categorie'))
  // Changing the kind of dish keeps every other filter, and a second tap lets it go.
  // The filter sheet can change the kind too, so what is current is read again each time.
  const update = () => {
    for (const [type, link] of links) {
      const current = choice?.type.has(type) ?? false
      link.href = address('#/explore', { ...choice, type: current ? [] : [type] })
      if (current) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
    }
  }
  update()
  return {
    root,
    update,
    /** Brings the chosen kind into view when it sits beyond the edge. */
    reveal() {
      const item = root.querySelector<HTMLElement>('[aria-current]')?.parentElement
      if (item) root.scrollLeft = item.offsetLeft - (root.clientWidth - item.offsetWidth) / 2
    },
  }
}
