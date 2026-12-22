import { picture } from '../ui.ts'

// Written by tools/previews.ts: how much wider than tall each dish looks to the
// viewer's own framing. With it a still sits exactly where the live dish will.
declare const __STILLS__: Record<string, number>
const shapes: Record<string, number> = typeof __STILLS__ === 'undefined' ? {} : __STILLS__

export function still(id: string, url: string, alt = '') {
  const image = picture(url, alt)
  const shape = shapes[id] ?? 1
  image.style.setProperty('--wide', String(Math.max(1, 1 / shape)))
  image.style.setProperty('--tall', String(Math.max(1, shape)))
  return image
}
