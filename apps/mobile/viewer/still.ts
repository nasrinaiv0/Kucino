import { framed } from '../gallery/framed.ts'
import { picture } from '../ui.ts'

/** The small one is for a grid of cards, the large one for the counter. */
type Size = 'card' | 'large'
type Still = {
  /** How much wider than tall the dish looks to the viewer's own framing (tools/previews.ts).
      With it a still sits exactly where the live dish will. */
  shape: number
  /** The colour of its table. */
  tone: string
  /** The dish as its cards show it, and what lies behind it there (tools/backdrops.ts). */
  still: readonly string[]
  behind: readonly string[]
}
declare const __STILLS__: Record<string, Still>
const stills: typeof __STILLS__ = typeof __STILLS__ === 'undefined' ? {} : __STILLS__
const at = (size: Size) => (size === 'card' ? 0 : 1)
export const toneOfStill = (id: string) => stills[id]?.tone
/** What the dish is made of, out of focus, with room for the dish in the middle. */
export function behindStill(id: string, size: Size) {
  const src = stills[id]?.behind[at(size)]
  if (!src) return null
  const image = framed({ src, width: 4, height: 5 })
  image.classList.add('behind')
  return image
}
export const still = (id: string, url: string, alt = '') => posed(url, stills[id]?.shape ?? 1, alt)
/** The dish for a card. `url` is its full picture, for a dish that has no smaller one yet. */
export const cardStill = (id: string, url: string, size: Size) =>
  still(id, stills[id]?.still[at(size)] ?? url)

/** A still of a dish that looks `shape` times as wide as it is tall. */
export function posed(url: string, shape: number, alt = '') {
  const image = picture(url, alt)
  image.style.setProperty('--wide', String(Math.max(1, 1 / shape)))
  image.style.setProperty('--tall', String(Math.max(1, shape)))
  return image
}
