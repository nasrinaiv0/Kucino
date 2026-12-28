/**
 * The engine of the glass kit the owner chose (docs/design/ui-kit.md), for browsers and the
 * Android app, where it is turned on. It is fetched after the first screen is up and shared by every piece of glass.
 */
import type { GlassScene, GlassSurfaceHandle } from '@moerat/liquid-glass'

import { curtainUp } from './curtain.ts'
import { decodeAside } from './decode.ts'

export type Kit = typeof import('@moerat/liquid-glass')
/** A piece of glass that the kit is drawing, for what moves on it: a lens (lens.ts), a press (press.ts). */
export type Live = { kit: Kit; scene: GlassScene; handle: GlassSurfaceHandle }
/** Something that moves on a piece of glass. It is told when the glass is there, and returns how to stop. */
export type Part = (live: Live) => () => void

/**
 * `kit` turns the kit's glass on. Everybody else has the page's own, which the graphics chip draws
 * by itself. The kit copies the page and every picture on it, and draws them again in each frame
 * that moves: measured on Home and Explore, four times the work of the page, five to seven times
 * the drawing, and about 450 MB of memory more. Phones stuttered. A switch for support, no setting.
 */
const KEY = 'kucino-ui-glass'
const QUIET = [
  '(prefers-reduced-transparency: reduce)',
  '(prefers-contrast: more)',
  '(forced-colors: active)',
]

let engine: Promise<Omit<Live, 'handle'> | null> | undefined
const look = () => (document.documentElement.dataset.appearance === 'dark' ? 'dark' : 'light')

/** Whether the person asked for less glass, or for more contrast. */
export const quiet = () => QUIET.some((query) => matchMedia(query).matches)

/** Whether the kit may draw here. If not, the page's own glass stays. */
export function wanted() {
  try {
    if (localStorage.getItem(KEY) !== 'kit') return false
  } catch {
    // Storage is closed to the page, so nobody can have asked.
    return false
  }
  if (quiet()) return false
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
  return { kit, scene }
}
export function load() {
  engine ??= wanted() ? open().catch(() => null) : Promise.resolve(null)
  return engine
}
