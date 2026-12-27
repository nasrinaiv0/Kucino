/**
 * The engine of the glass kit the owner chose (docs/design/ui-kit.md), for browsers and the
 * Android app. It is fetched after the first screen is up and shared by every piece of glass.
 */
import type { GlassScene, GlassSurfaceHandle } from '@moerat/liquid-glass'

import { curtainUp } from './curtain.ts'
import { decodeAside } from './decode.ts'
import { judgePace, wasSlow } from './pace.ts'

export type Kit = typeof import('@moerat/liquid-glass')
/** A piece of glass that the kit is drawing, for what moves on it: a lens (lens.ts), a press (press.ts). */
export type Live = { kit: Kit; scene: GlassScene; handle: GlassSurfaceHandle }
/** Something that moves on a piece of glass. It is told when the glass is there, and returns how to stop. */
export type Part = (live: Live) => () => void

/** `drawn` keeps the page's own glass, `kit` the kit's on any phone. Switches for support, not settings. */
const KEY = 'kucino-ui-glass'
const QUIET = [
  '(prefers-reduced-transparency: reduce)',
  '(prefers-contrast: more)',
  '(forced-colors: active)',
]

let engine: Promise<Omit<Live, 'handle'> | null> | undefined
const look = () => (document.documentElement.dataset.appearance === 'dark' ? 'dark' : 'light')

/** Whether the kit may draw here. If not, the page's own glass stays. */
export function wanted() {
  try {
    const asked = localStorage.getItem(KEY)
    if (asked === 'drawn' || (asked !== 'kit' && wasSlow())) return false
  } catch {
    // Storage is closed to the page. The glass does not depend on it.
  }
  if (QUIET.some((query) => matchMedia(query).matches)) return false
  return 'OffscreenCanvas' in window && 'transferControlToOffscreen' in HTMLCanvasElement.prototype
}
async function open() {
  const kit = await import('@moerat/liquid-glass')
  await curtainUp()
  decodeAside()
  // `tinted` is the stronger of the two looks that iOS offers in its own settings. Every page
  // here is full of food, and marks have to stand out from all of it.
  const scene = kit.createGlassScene({ root: document.body, appearance: look(), tintAmount: 'tinted' })
  // Light, dark and the theme's colours are chosen in the app, so the system's own setting is
  // not enough. Telling the kit also makes it read the surfaces' colours again.
  new MutationObserver(() => scene.configure({ appearance: look() })).observe(document.documentElement, {
    attributeFilter: ['data-appearance', 'data-palette'],
  })
  judgePace()
  return { kit, scene }
}
export function load() {
  engine ??= wanted() ? open().catch(() => null) : Promise.resolve(null)
  return engine
}
