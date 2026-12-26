import { framed } from '../gallery/framed.ts'
import { picture } from '../ui.ts'

// How much wider than tall each dish looks to the viewer's own framing (tools/previews.ts), and
// the colour of its table, and what lies behind it there (tools/backdrops.ts). With the first a
// still sits exactly where the live dish will.
declare const __STILLS__: Record<string, readonly [shape: number, tone: string, behind?: string]>
const stills: typeof __STILLS__ = typeof __STILLS__ === 'undefined' ? {} : __STILLS__
export const toneOfStill = (id: string) => stills[id]?.[1]
/** What the dish is made of, out of focus, with room for the dish in the middle. */
export function behindStill(id: string) {
  const src = stills[id]?.[2]
  if (!src) return null
  const image = framed({ src, width: 4, height: 5 })
  image.classList.add('behind')
  return image
}

export const still = (id: string, url: string, alt = '') => posed(url, stills[id]?.[0] ?? 1, alt)

/** A still of a dish that looks `shape` times as wide as it is tall. */
export function posed(url: string, shape: number, alt = '') {
  const image = picture(url, alt)
  image.style.setProperty('--wide', String(Math.max(1, 1 / shape)))
  image.style.setProperty('--tall', String(Math.max(1, shape)))
  return image
}
