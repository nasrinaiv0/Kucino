/**
 * Glass under sheets, bars and fields. The page draws its own frosted glass everywhere, and
 * something better takes over where it can. On iOS 26 the app offers Apple's material
 * (apps/native/ios/Glass.swift): the page puts a scrolling box under the surface, WebKit shows
 * that box as a native view, and the app fills it. In browsers and the Android app the owner's
 * glass kit draws it (liquid.ts). Either way the page keeps its own glass until the other one
 * is really there.
 */

import { channels } from './colour.ts'
import { type Part, wanted } from './engine.ts'
import { liquid } from './liquid.ts'

type Order = { height: number; radius: number; dark: boolean; tint: number[] }
type Bridge = { postMessage(order: Order): Promise<unknown> }
declare global {
  interface Window {
    readonly webkit?: { readonly messageHandlers?: { readonly glass?: Bridge } }
  }
}

/** The app finds a box by the height of what is in it, so every box has its own. */
const SHORTEST = 4000
const APART = 8
const HEIGHTS = 500
/** Stops asking when WebKit keeps throwing the native view out. */
const TRIES = 4
let made = 0
let watching = false
const orders = new WeakMap<Element, () => void>()

function watch() {
  if (watching) return
  watching = true
  const again = () => {
    for (const box of document.querySelectorAll('.pane')) orders.get(box)?.()
  }
  document.addEventListener('glass-lost', again)
  new MutationObserver(again).observe(document.documentElement, { attributeFilter: ['data-appearance'] })
}
function lay(surface: HTMLElement, bridge: Bridge) {
  const height = SHORTEST + (made++ % HEIGHTS) * APART
  const filler = document.createElement('i')
  filler.style.height = `${height}px`
  const box = document.createElement('span')
  box.className = 'pane'
  box.setAttribute('aria-hidden', 'true')
  box.append(filler)
  let tries = 0
  const order = async () => {
    if (!box.isConnected || tries >= TRIES) return surface.classList.remove('native')
    tries++
    const { color, borderTopLeftRadius } = getComputedStyle(box)
    const tint = channels(color)
    const placed = await bridge
      .postMessage({
        height,
        radius: Number.parseFloat(borderTopLeftRadius) || 0,
        // The photo viewer is dark in either theme, so the tint decides.
        dark: Math.max(...tint.slice(0, 3)) < 0.5,
        tint,
      })
      .catch(() => false)
    surface.classList.toggle('native', placed === true && box.isConnected)
  }
  orders.set(box, () => void order())
  // Runs once the surface is on the page, and again if it comes back to it.
  new ResizeObserver(([entry]) => {
    if (!entry?.contentRect.width) {
      tries = 0
      surface.classList.remove('native')
    } else if (!surface.classList.contains('native')) void order()
  }).observe(box)
  surface.prepend(box)
  watch()
}
/** The bend did not arrive, so the page's own frosted glass stays. */
const plain = () => {}

/** `part` is what moves on the glass where the kit draws it. A button is pressed like glass anyway. */
export function glass<Surface extends HTMLElement>(surface: Surface, part?: Part): Surface {
  surface.classList.add('material')
  const bridge = window.webkit?.messageHandlers?.glass
  if (bridge) lay(surface, bridge)
  else if (wanted()) liquid(surface, part)
  // Glass that carries marks. A sheet and a field hold words, which want an even ground.
  else if (surface.matches('nav, button, a'))
    void import('./bend.ts').then(({ bend }) => bend(surface), plain)
  return surface
}
