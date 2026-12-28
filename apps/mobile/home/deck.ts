import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { photoCard } from '../shell/card.ts'
import { marksOf } from '../shell/marks.ts'
import { button, type Child, el, local, motion } from '../ui.ts'
import { dishFace } from './face.ts'

/** With less of the counter than this on the screen, nothing on it moves. */
const IN_VIEW = 0.2
/** Dishes on a turning counter. The one facing you is `chosen`. */
export function deck(
  cards: RecipeCard[],
  start: number,
  label: string,
  chosen: (index: number) => void,
  open: (card: RecipeCard) => void,
  note: (card: RecipeCard) => Child,
) {
  const root = el('ul', 'deck')
  root.setAttribute('aria-label', label)
  let current = start
  let frame = 0
  /** The size the cards were last centred for. */
  let settled = ''
  const size = () => `${root.clientWidth}x${root.clientHeight}`
  const centre = (item: HTMLElement, smooth: boolean) =>
    root.scrollTo({
      left: item.offsetLeft - (root.clientWidth - item.offsetWidth) / 2,
      behavior: smooth && motion() ? 'smooth' : 'instant',
    })
  /** Vapour moves on the dish in front only, and only while it can be seen. */
  const enliven = (index: number, seen = root.dataset.seen === 'true') => {
    root.dataset.seen = String(seen)
    for (const [at, item] of items.entries()) {
      item.toggleAttribute('data-alive', seen && at === index)
      if (seen && at === index) item.toggleAttribute('data-aired', true)
    }
  }
  const items = cards.map((card, index) => {
    const look = dishFace(card, 'large')
    if (Math.abs(index - start) > 1)
      for (const image of [look?.behind, look?.image]) if (image) image.loading = 'lazy'
    const face = button('face', null, () => (index === current ? open(card) : centre(item, true)))
    photoCard(face, {
      subject: card.id,
      image: look?.image,
      behind: look?.behind,
      air: look?.air,
      tone: look?.tone,
      title: local(card.title),
      note: note(card),
      marks: marksOf(card.id, card.facts?.health?.score),
    })
    face.addEventListener('focus', () => {
      if (face.matches(':focus-visible')) centre(item, true)
    })
    const item = el('li', '', face)
    // Its vapour has run its rounds, and may do so again when the dish next comes to the front.
    item.addEventListener('animationend', ({ animationName }) => {
      if (animationName.startsWith('vapour')) item.removeAttribute('data-aired')
    })
    return item
  })
  root.append(...items)
  root.addEventListener(
    'scroll',
    () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        // A turned or folded phone has cards of another size, which moves them all. Nobody chose
        // another dish: the one in front is put back in front, below.
        if (size() !== settled) return
        const middle = root.scrollLeft + root.clientWidth / 2
        const distance = (item: HTMLElement) => Math.abs(item.offsetLeft + item.offsetWidth / 2 - middle)
        const next = items.reduce(
          (best, item, i) => (distance(item) < distance(items[best] ?? item) ? i : best),
          0,
        )
        if (next === current) return
        current = next
        enliven(next)
        chosen(next)
      })
    },
    { passive: true },
  )
  const resized = new ResizeObserver(() => {
    const item = items[current]
    if (!item || !root.clientWidth) return
    settled = size()
    centre(item, false)
  })
  resized.observe(root)
  const watch = new IntersectionObserver(
    (seen) => enliven(current, (seen.at(-1)?.intersectionRatio ?? 0) > IN_VIEW - 0.01),
    { threshold: [0, IN_VIEW] },
  )
  watch.observe(root)
  return {
    root,
    /** Call once attached: only then does the deck have a width to centre in. */
    settle() {
      const item = items[start]
      settled = size()
      if (item) centre(item, false)
    },
    /** Turns the counter until this dish faces the front. */
    show(index: number) {
      const item = items[index]
      if (item) centre(item, true)
    },
    dispose() {
      cancelAnimationFrame(frame)
      resized.disconnect()
      watch.disconnect()
    },
  }
}
