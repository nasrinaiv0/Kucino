import { picture } from '../ui.ts'

// How much wider than tall each dish looks to the viewer's own framing (tools/previews.ts), and
// a colour taken from it (tools/build.ts). With the first a still sits exactly where the live
// dish will.
declare const __STILLS__: Record<string, readonly [shape: number, tone: string]>
const stills: typeof __STILLS__ = typeof __STILLS__ === 'undefined' ? {} : __STILLS__
export const toneOfStill = (id: string) => stills[id]?.[1]

export const still = (id: string, url: string, alt = '') => posed(url, stills[id]?.[0] ?? 1, alt)

/** A still of a dish that looks `shape` times as wide as it is tall. */
export function posed(url: string, shape: number, alt = '') {
  const image = picture(url, alt)
  image.style.setProperty('--wide', String(Math.max(1, 1 / shape)))
  image.style.setProperty('--tall', String(Math.max(1, shape)))
  return image
}
