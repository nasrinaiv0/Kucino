/**
 * One piece of glass that shows what is behind it (pane.ts), over the frosted glass it has anyway.
 * The change between the two is a short fade, and the frosted one is only put away once it is over.
 */
import type { Box } from './behind.ts'
import { pane } from './bend.ts'
import type { Laid, Look } from './chip.ts'
import { channels } from './colour.ts'
import { type Optics, optics } from './optics.ts'

/** What is soft needs no more dots than this, and the round ends are cut by the browser itself. */
const FINEST = 1
/** As long as styles/material.css fades it in, in ms. */
const FADED = 260
/** A button goes with its page, and what drew it is kept for the next. */
const spare: Optics[] = []

export type View = ReturnType<typeof view>
export function view(surface: HTMLElement) {
  const sight = document.createElement('span')
  sight.className = 'sight'
  sight.setAttribute('aria-hidden', 'true')
  let drawing: Optics | undefined
  let look: Look | undefined
  let drawn = ''
  let shown = false
  let leaving = 0
  const hide = () => {
    drawn = ''
    if (!shown) return
    shown = false
    window.clearTimeout(leaving)
    surface.classList.remove('clear')
    sight.classList.remove('seen')
  }
  const own = {
    surface,
    hide,
    get optics() {
      return drawing
    },
    /** What it looks like, once it is seen. */
    get look() {
      return shown ? look : undefined
    },
    /** The folded tabs, or the round button that stands for them: one of them is always away. The
        name of the page is away with what holds it. */
    get hidden() {
      return [surface, surface.parentElement].some((one) => one && getComputedStyle(one).opacity === '0')
    },
    get box(): Box {
      const { left, top, width, height } = surface.getBoundingClientRect()
      return { x: left, y: top, width, height }
    },
    /** Where it is once it lies still. The round button of the tabs waits a little to the side. */
    get rest(): Box {
      const { offsetParent, offsetLeft, offsetTop, offsetWidth: width, offsetHeight: height } = surface
      const { left = 0, top = 0 } = offsetParent?.getBoundingClientRect() ?? {}
      return { x: left + offsetLeft, y: top + offsetTop, width, height }
    },
    /** Puts the canvas under what stands on the surface, and makes one where there is none. */
    lay() {
      if (drawing?.lost) {
        drawing.canvas.remove()
        drawing = undefined
        hide()
      }
      if (!drawing) {
        drawing = spare.pop() ?? optics()
        sight.append(drawing.canvas)
        own.size()
      }
      // The round button of the tabs is emptied for every page.
      if (sight.parentElement !== surface) surface.prepend(sight)
      if (getComputedStyle(surface).position === 'static') surface.style.position = 'relative'
    },
    /** Setting a size empties a canvas, so the frosted glass takes over until it is drawn again. */
    size() {
      hide()
      look = undefined
      const fine = Math.min(FINEST, Math.max(1, devicePixelRatio))
      if (drawing)
        Object.assign(drawing.canvas, {
          width: Math.round(surface.offsetWidth * fine),
          height: Math.round(surface.offsetHeight * fine),
        })
    },
    /** Its colours have changed. */
    again() {
      look = undefined
      drawn = ''
    },
    draw(squares: readonly Laid[]) {
      const now = squares.map(({ stamp, to }) => `${stamp} ${to.x.toFixed(4)} ${to.y.toFixed(4)}`).join()
      if (!drawing || now === drawn) return
      look ??= read(surface, sight)
      drawing.piece(surface.offsetWidth, surface.offsetHeight, squares, look)
      drawn = now
      if (shown) return
      shown = true
      sight.classList.add('seen')
      leaving = window.setTimeout(() => surface.classList.add('clear'), FADED)
    },
    /** The surface has left the page. */
    leave() {
      hide()
      if (drawing && !drawing.lost) spare.push(drawing)
      drawing?.canvas.remove()
      drawing = undefined
    },
  }
  return own
}
/** What the glass would be made of in a browser that bends the page, as the style sheet has it. */
function read(surface: HTMLElement, sight: HTMLElement): Look {
  surface.classList.add('bent')
  surface.style.setProperty('--bend', 'none')
  sight.style.removeProperty('--gleam')
  const own = getComputedStyle(sight)
  const frost = own.getPropertyValue('--frost')
  const amounts = (name: string) =>
    [...frost.matchAll(new RegExp(`${name}\\(([\\d.]+)`, 'g'))].map(([, amount]) => Number(amount))
  const [rich = 1] = amounts('saturate')
  const [lift = 1, dim = 1] = amounts('brightness')
  const thin = Math.min(surface.offsetWidth, surface.offsetHeight)
  const corner = own.borderTopLeftRadius
  const radius = Number.parseFloat(corner) || 0
  const look = {
    ...pane(thin),
    radius: Math.min(corner.endsWith('%') ? (radius / 100) * thin : radius, thin / 2),
    ...{ rich, lift, dim },
    veil: channels(own.color),
  }
  const gleam = own.getPropertyValue('--gleam')
  surface.classList.remove('bent')
  surface.style.removeProperty('--bend')
  sight.style.setProperty('--gleam', gleam)
  return look
}
