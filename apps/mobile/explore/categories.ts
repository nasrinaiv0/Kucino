import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { miniOf } from '../gallery/mini.ts'
import { dishFace, pictured } from '../home/face.ts'
import { gather } from '../meats/family.ts'
import type { Soon } from '../menu/dishes.ts'
import { el, picture, t } from '../ui.ts'
import { address, type Choice, TYPES, valuesOf } from './facets.ts'
import { valueName } from './labels.ts'

/**
 * Round picture links for each kind of dish, the owner's specials first. A photograph is shown
 * where there is one, of a recipe or of a dish that is coming soon, and a 3D dish where there is
 * not. A kind with no dish at all has no link here: the filter sheet names those in words.
 */
export function categories(all: RecipeCard[], choice?: Choice, soon: readonly Soon[] = []) {
  const cards = gather(all, null)
  const links = new Map<string, HTMLAnchorElement>()
  const taken = new Set<string>()
  const items = ['special', ...TYPES].flatMap((type) => {
    const dishes = cards.filter((card) => valuesOf(card).type.includes(type))
    // Each circle shows a different dish while there are enough to go round.
    const free = dishes.filter((card) => !taken.has(card.id))
    const later = soon.find((dish) => dish.type === type && dish.finished)?.photos[0]
    const shot = free.find(pictured)
    const face = shot ?? (later ? null : (free[0] ?? dishes[0]))
    if (!face && !later) return []
    if (face) taken.add(face.id)
    const look = face
      ? dishFace(face, 'small')
      : later && { image: picture(miniOf(later.thumb)), tone: later.tone }
    if (look) look.image.loading = 'lazy'
    const photo = el('span', 'category-photo box', look?.image)
    if (look?.tone) photo.style.setProperty('--tone', look.tone)
    const item = el('a', 'category', photo, el('span', '', valueName(type)))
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
