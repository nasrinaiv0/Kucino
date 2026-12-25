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
  // Light, dark and the theme's colours are chosen in the app, so the system's own setting is
  // not enough. Telling the kit also makes it read the surfaces' colours again.
  new MutationObserver(() => made.configure({ appearance: look() })).observe(document.documentElement, {
    attributeFilter: ['data-appearance', 'data-palette'],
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
/**
 * When a surface changes size, the kit leaves its glass at the old size until it has drawn the
 * new one, which is a few frames on a phone and far longer on a slow machine. For that time
 * the surface is marked, and the page's own glass stands in at the right size.
 */
const RESIZING = 'glassResizing'
/**
 * The kit says that its glass is there as soon as it has asked for the picture. A busy phone
 * may need most of a second more to put it on the screen. Until it is there the page's own glass
 * stays, so words behind a bar never show through it bare. If it never comes, it just stays.
 */
const SHOWN = 'glassShown'
const ENTERED = 'data-lg-entered'
const LOOK_EVERY = 60
const LOOK_FOR = 20_000
/**
 * Whether a picture has reached the kit's canvas. A canvas drawn from another thread keeps the
 * size every new canvas has, 300 by 150, until its first picture arrives.
 */
function painted(surface: HTMLElement) {
  const canvas = surface.querySelector<HTMLCanvasElement>(':scope > canvas')
  return !!canvas && (canvas.width !== 300 || canvas.height !== 150)
}
/** Where the kit has put its glass under a surface, as it wrote it. */
function placed(surface: HTMLElement) {
  const glass = surface.querySelector<HTMLElement>(':scope > [data-lg-canvas]')
  return glass ? `${glass.style.width} ${glass.style.height}` : ''
}

/** Draws the kit's glass under a surface while it is on the page. */
export function liquid(surface: HTMLElement) {
  if (!wanted()) return
  let handle: GlassSurfaceHandle | undefined
  let asked = false
  let arriving = 0
  let size = ''
  /** The size the kit's glass still has, and where it stood, while the surface waits for it. */
  let stale = { size: '', glass: '' }
  // The kit moves its glass to the new size by writing the canvas's place: that ends the wait.
  const settled = new MutationObserver(() => {
    if (surface.hasAttribute(ENTERED) && !arriving) arrive(performance.now() + LOOK_FOR)
    if (RESIZING in surface.dataset && placed(surface) !== stale.glass) delete surface.dataset[RESIZING]
  })
  /** Hands the surface over to the kit in the frame after its first picture. */
  const arrive = (until: number) => {
    arriving = window.setTimeout(() => {
      if (painted(surface)) surface.dataset[SHOWN] = ''
      else if (performance.now() < until) arrive(until)
    }, LOOK_EVERY)
  }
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
      const now = `${surface.offsetWidth}x${surface.offsetHeight}`
      if (!asked) {
        void place()
        settled.observe(surface, { attributes: true, attributeFilter: ['style', ENTERED], subtree: true })
      } else {
        handle?.update({ radius: corners(surface) })
        if (now === stale.size) delete surface.dataset[RESIZING]
        else if (now !== size && surface.hasAttribute(ENTERED) && !(RESIZING in surface.dataset)) {
          stale = { size, glass: placed(surface) }
          surface.dataset[RESIZING] = ''
        }
      }
      size = now
      return
    }
    handle?.remove()
    handle = undefined
    asked = false
    settled.disconnect()
    window.clearTimeout(arriving)
    arriving = 0
    delete surface.dataset[SHOWN]
    delete surface.dataset[RESIZING]
  }).observe(surface)
}
