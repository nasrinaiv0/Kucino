/**
 * Liquid glass in browsers and the Android app, from the kit the owner chose
 * (docs/design/ui-kit.md). It bends and frosts what lies behind a surface, as the glass of
 * current iOS does. Its engine is fetched after the first screen is up, and until it has drawn
 * a surface that surface keeps the page's own frosted glass, which is also what stays where
 * the kit cannot run or a person has asked for less transparency.
 *
 * The live 3D picture is not handed to the kit. Copying it out every frame stalls the drawing,
 * and behind glass this frosted the dish reads as the page's own colour either way.
 */
import type { GlassScene, GlassSurfaceHandle } from '@moerat/liquid-glass'
import { channels } from './colour.ts'

/** `drawn` keeps the page's own glass. A support switch, not a setting people are shown. */
const KEY = 'kucino-ui-glass'
/**
 * The page's own glass colour, laid into the kit's glass. Measured with pure black and pure
 * white behind a sheet, text then keeps more than 4.5:1 in both themes; the kit's bare glass
 * does not.
 */
const TINT = 'var(--glass)'
const QUIET = [
  '(prefers-reduced-transparency: reduce)',
  '(prefers-contrast: more)',
  '(forced-colors: active)',
]

let scene: Promise<GlassScene | null> | undefined
const look = () => (document.documentElement.dataset.appearance === 'dark' ? 'dark' : 'light')

function wanted() {
  try {
    if (localStorage.getItem(KEY) === 'drawn') return false
  } catch {
    // Storage is closed to the page. The glass does not depend on it.
  }
  if (QUIET.some((query) => matchMedia(query).matches)) return false
  return 'OffscreenCanvas' in window && 'transferControlToOffscreen' in HTMLCanvasElement.prototype
}
async function open() {
  const { createGlassScene } = await import('@moerat/liquid-glass')
  const made = createGlassScene({ root: document.body, appearance: look() })
  // The theme can be chosen in the app, so the system's own setting is not enough.
  new MutationObserver(() => made.configure({ appearance: look() })).observe(document.documentElement, {
    attributeFilter: ['data-appearance'],
  })
  return made
}
function engine() {
  scene ??= wanted() ? open().catch(() => null) : Promise.resolve(null)
  return scene
}
/** The corners the page gave the surface: a number, or round ends. */
function corners(surface: HTMLElement) {
  const radius = Number.parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 0
  return radius * 2 >= Math.min(surface.offsetWidth, surface.offsetHeight) - 1 ? 'capsule' : radius
}
/** Draws the kit's glass under a surface while it is on the page. */
export function liquid(surface: HTMLElement) {
  if (!wanted()) return
  let handle: GlassSurfaceHandle | undefined
  let asked = false
  const place = async () => {
    asked = true
    // Read before the kit takes over: a surface of the photo viewer is dark in either theme.
    const dark = Math.max(...channels(getComputedStyle(surface).backgroundColor).slice(0, 3)) < 0.5
    const made = await engine()
    if (!made || made.error || !surface.isConnected || handle) return
    handle = made.addSurface(surface, {
      radius: corners(surface),
      material: 'regular',
      tint: TINT,
      floating: true,
      appearance: dark ? 'dark' : 'light',
      // The page decides light or dark. Glass that changes its mind over a photo would take
      // the text's contrast with it.
      adaptive: false,
    })
  }
  // Runs once the surface is on the page, and lets go when it leaves.
  new ResizeObserver(([entry]) => {
    if (entry?.contentRect.width) {
      if (!asked) void place()
      else handle?.update({ radius: corners(surface) })
      return
    }
    handle?.remove()
    handle = undefined
    asked = false
  }).observe(surface)
}
