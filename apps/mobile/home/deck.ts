import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { photosFor } from '../gallery/photos.ts'
import { halalBadge } from '../halal/mark.ts'
import { photoCard } from '../shell/card.ts'
import { button, el, local, motion, picture } from '../ui.ts'

export function dishPhoto(card: RecipeCard) {
  return photosFor(card.id)[0] ?? null
}
/** Dishes on a turning counter. The one facing you is `chosen`. */
export function deck(
  cards: RecipeCard[],
  start: number,
  label: string,
  chosen: (index: number) => void,
  open: (card: RecipeCard) => void,
  note: (card: RecipeCard) => string,
) {
  const root = el('ul', 'deck')
  root.setAttribute('aria-label', label)
  let current = start
  let frame = 0
  const centre = (item: HTMLElement, smooth: boolean) =>
    root.scrollTo({
      left: item.offsetLeft - (root.clientWidth - item.offsetWidth) / 2,
      behavior: smooth && motion() ? 'smooth' : 'instant',
    })
  const items = cards.map((card, index) => {
    const photo = dishPhoto(card)
    const image = photo ? picture(photo.src) : card.preview ? picture(card.preview.url, '', 'model') : null
    if (image && Math.abs(index - start) > 1) image.loading = 'lazy'
    const face = button('face', null, () => (index === current ? open(card) : centre(item, true)))
    photoCard(face, {
      subject: card.id,
      image,
      tone: photo?.tone,
      title: local(card.title),
      note: note(card),
      mark: halalBadge(card.id),
    })
    face.addEventListener('focus', () => {
      if (face.matches(':focus-visible')) centre(item, true)
    })
    const item = el('li', '', face)
    return item
  })
  root.append(...items)
  root.addEventListener(
    'scroll',
    () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        const middle = root.scrollLeft + root.clientWidth / 2
        const distance = (item: HTMLElement) => Math.abs(item.offsetLeft + item.offsetWidth / 2 - middle)
        const next = items.reduce(
          (best, item, i) => (distance(item) < distance(items[best] ?? item) ? i : best),
          0,
        )
        if (next === current) return
        current = next
        chosen(next)
      })
    },
    { passive: true },
  )
  return {
    root,
    /** Call once attached: only then does the deck have a width to centre in. */
    settle() {
      const item = items[start]
      if (item) centre(item, false)
    },
    /** Turns the counter until this dish faces the front. */
    show(index: number) {
      const item = items[index]
      if (item) centre(item, true)
    },
    dispose: () => cancelAnimationFrame(frame),
  }
}
