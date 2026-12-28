import type { Scene } from '../../../packages/contracts/scene.ts'
import { clamp, mix, PointerIntent, ramp } from './motion.ts'

type Point = { x: number; y: number; at: number }
type Input = {
  redraw: () => void
  tap: (x: number, y: number) => void
  flip: () => void
  page: (delta: number) => void
  reduced: () => boolean
  expanded: () => boolean
  slide: (dx: number) => void
  release: (dx: number, velocity: number) => void
  /** One finger sideways turns the dish, because there is no other to go to. */
  turns: boolean
}
// A single finger travelling sideways picks a dish (or a page of ingredients), if there are any.
// Rotation uses two fingers, Shift with a mouse, a mostly vertical drag, or keys.
type Gesture = 'undecided' | 'swipe' | 'rotate' | 'ignore'
// Leave the screen edges to the iOS and Android system back gestures.
const EDGE = 24
const INTRO_TURN = 26
type Tap = Point & { seen: number }
/** A second tap close behind the first. A busy frame can hold the first one up, so the wait
 *  counts from when it was seen: until then nothing has answered it. */
export const doubled = (last: Tap, next: Point) =>
  next.at - last.seen <= 280 && next.at - last.at <= 600 && Math.hypot(next.x - last.x, next.y - last.y) < 36
const span = (points: Map<number, Point>) => {
  const [a, b] = points.values()
  return a && b ? Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) : 1
}

export class Orbit {
  yaw = 0
  pitch = 40
  zoom = 1
  /** When the finger made the first move that no picture has answered yet, or 0. */
  asked = 0
  #defaults: Scene['camera']
  #input: Input
  #surface: HTMLCanvasElement
  #points = new Map<number, Point>()
  #intent = new PointerIntent()
  #v = 0
  #reset: { yaw: number; pitch: number; zoom: number; at: number; ms: number } | null = null
  #pending: Tap | null = null
  #delay = 0
  #events = new AbortController()
  #gesture: Gesture = 'undecided'
  #origin: Point | null = null
  #travel = 0
  #speed = 0
  constructor(surface: HTMLCanvasElement, config: Scene['camera'], input: Input) {
    this.#surface = surface
    this.#defaults = config
    this.#input = input
    this.yaw = config.yaw
    this.pitch = config.elevation
    const options = { signal: this.#events.signal }
    surface.addEventListener('pointerdown', this.#start, options)
    surface.addEventListener('pointermove', this.#drag, options)
    surface.addEventListener('pointerup', this.#up, options)
    surface.addEventListener('pointercancel', this.cancel, options)
    surface.addEventListener(
      'lostpointercapture',
      (event) => {
        if (this.#points.has(event.pointerId)) this.cancel()
      },
      options,
    )
    surface.addEventListener('contextmenu', (e) => e.preventDefault(), options)
    surface.addEventListener(
      'wheel',
      (e) => {
        // On a page that scrolls, the wheel belongs to the page.
        if (e.ctrlKey || e.metaKey || this.#input.turns) return
        e.preventDefault()
        this.adjust(0, 0, Math.exp(-clamp(e.deltaY, -160, 160) * 0.002))
      },
      { ...options, passive: false },
    )
    surface.addEventListener(
      'keydown',
      (event) => {
        const key = event.key
        switch (key) {
          case 'ArrowLeft':
            this.adjust(-18, 0)
            break
          case 'ArrowRight':
            this.adjust(18, 0)
            break
          case 'ArrowUp':
            this.adjust(0, 6)
            break
          case 'ArrowDown':
            this.adjust(0, -6)
            break
          case '=':
          case '+':
            this.adjust(0, 0, 1.12)
            break
          case '-':
            this.adjust(0, 0, 0.89)
            break
          case 'Home':
          case '0':
            this.reset()
            break
          case 'PageUp':
            this.#input.page(-1)
            break
          case 'PageDown':
            this.#input.page(1)
            break
          case 'Enter':
          case ' ':
            if (!event.repeat) this.#input.flip()
            break
          default:
            return
        }
        event.preventDefault()
      },
      options,
    )
  }
  cancel = () => {
    this.#points.clear()
    this.#intent.cancel()
    clearTimeout(this.#delay)
    this.#pending = null
    this.#v = 0
    this.#drop()
    this.#reset = null
  }
  #drop() {
    if (this.#gesture === 'swipe') this.#input.release(0, 0)
    this.#gesture = 'undecided'
    this.#origin = null
    this.#travel = 0
    this.#speed = 0
  }
  dispose() {
    this.cancel()
    this.#events.abort()
  }
  #point(event: PointerEvent): Point {
    const rect = this.#surface.getBoundingClientRect()
    return { x: event.clientX - rect.x, y: event.clientY - rect.y, at: event.timeStamp }
  }
  #start = (event: PointerEvent) => {
    if (event.button !== 0) return
    const p = this.#point(event)
    this.#surface.setPointerCapture(event.pointerId)
    this.#intent.start(event.pointerId, p.x, p.y, p.at)
    this.#points.set(event.pointerId, p)
    this.#v = 0
    this.#reset = null
    if (this.#points.size > 1) {
      this.#drop()
      this.#gesture = 'rotate'
      clearTimeout(this.#delay)
      this.#pending = null
      return
    }
    this.#gesture = event.shiftKey ? 'rotate' : 'undecided'
    this.#origin = { x: event.clientX, y: event.clientY, at: p.at }
    this.#travel = 0
    this.#speed = 0
  }
  #classify(event: PointerEvent) {
    const from = this.#origin
    if (!from) return 'rotate'
    const x = Math.abs(event.clientX - from.x)
    if (x <= Math.abs(event.clientY - from.y) * 1.15) return 'rotate'
    if (from.x < EDGE || from.x > window.innerWidth - EDGE) return 'ignore'
    return this.#input.turns ? 'rotate' : 'swipe'
  }
  #centre() {
    let sum = 0
    for (const point of this.#points.values()) sum += point.x
    return sum / this.#points.size
  }
  #drag = (event: PointerEvent) => {
    const point = this.#points.get(event.pointerId)
    if (!point) return
    // A busy phone hands over several moves at once. The first of them has waited longest.
    this.asked ||= (event.getCoalescedEvents?.()[0] ?? event).timeStamp
    const next = this.#point(event)
    const before = span(this.#points)
    const middle = this.#centre()
    this.#points.set(event.pointerId, next)
    this.#intent.move(event.pointerId, next.x, next.y)
    if (!this.#intent.moved) return
    clearTimeout(this.#delay)
    this.#pending = null
    const turn = 270 / Math.max(300, Math.min(540, this.#surface.clientWidth))
    if (this.#points.size >= 2) {
      this.adjust((this.#centre() - middle) * turn, 0, span(this.#points) / before)
      return
    }
    if (this.#gesture === 'undecided') this.#gesture = this.#classify(event)
    if (this.#gesture === 'ignore') return
    if (this.#gesture === 'swipe' && this.#origin) {
      const travel = event.clientX - this.#origin.x
      this.#speed = mix(this.#speed, (travel - this.#travel) / Math.max(7, next.at - point.at), 0.6)
      this.#travel = travel
      if (!this.#input.expanded()) this.#input.slide(travel)
      return
    }
    const dx = (next.x - point.x) * turn
    const v = clamp(dx / Math.max(7, next.at - point.at), -0.45, 0.45)
    this.#v = this.#input.reduced() ? 0 : mix(this.#v, v, 0.48)
    this.adjust(dx, (next.y - point.y) * 0.32)
  }
  #up = (event: PointerEvent) => {
    const next = this.#point(event)
    const old = this.#points.get(event.pointerId)
    this.#points.delete(event.pointerId)
    if (!old) return
    if (next.at - old.at > 70) this.#v = 0
    const tap = this.#intent.end(event.pointerId, next.x, next.y, next.at)
    if (this.#gesture === 'swipe') {
      const travel = this.#travel
      // A pause before lifting the finger is not a flick.
      const speed = next.at - old.at > 90 ? 0 : this.#speed
      this.#gesture = 'undecided'
      if (!this.#input.expanded()) this.#input.release(travel, speed)
      else if (Math.abs(travel) > 38) this.#input.page(Math.sign(-travel))
    }
    if (!tap) {
      this.#input.redraw()
      return
    }
    clearTimeout(this.#delay)
    const last = this.#pending
    if (last && doubled(last, next)) {
      this.reset()
      return
    }
    if (last) this.#input.tap(last.x, last.y)
    this.#pending = { ...next, seen: performance.now() }
    this.#delay = window.setTimeout(() => {
      this.#pending = null
      this.#input.tap(next.x, next.y)
    }, 240)
  }
  adjust(x: number, y: number, z = 1) {
    this.#reset = null
    this.yaw = (this.yaw + x) % 360
    this.pitch = clamp(this.pitch + y, 12, 84)
    this.zoom = clamp(this.zoom * z, this.#defaults.minZoom, this.#defaults.maxZoom)
    this.#input.redraw()
  }
  /** Settle into the authored camera from a slight turn when a dish first appears. */
  intro() {
    if (this.#input.reduced()) return
    const config = this.#defaults
    this.yaw = config.yaw - INTRO_TURN
    this.#reset = { yaw: this.yaw, pitch: config.elevation + 7, zoom: 0.94, at: performance.now(), ms: 900 }
    this.#input.redraw()
  }
  reset() {
    this.cancel()
    const config = this.#defaults
    const delta = ((this.yaw - config.yaw + 540) % 360) - 180
    if (this.#input.reduced()) {
      this.yaw = config.yaw
      this.pitch = config.elevation
      this.zoom = 1
    } else
      this.#reset = {
        yaw: config.yaw + delta,
        pitch: this.pitch,
        zoom: this.zoom,
        at: performance.now(),
        ms: 360,
      }
    this.#input.redraw()
  }
  get dragging() {
    return this.#points.size > 0 && this.#intent.moved
  }
  advance(ms: number, at: number) {
    const reset = this.#reset
    if (reset) {
      const t = ramp(at - reset.at, 0, reset.ms)
      this.yaw = mix(reset.yaw, this.#defaults.yaw, t)
      this.pitch = mix(reset.pitch, this.#defaults.elevation, t)
      this.zoom = mix(reset.zoom, 1, t)
      if (t === 1) this.#reset = null
      return !!this.#reset
    }
    if (this.#input.reduced() || this.#points.size || Math.abs(this.#v) < 0.002) return false
    const delta = Math.min(60, ms)
    this.yaw = (this.yaw + this.#v * delta) % 360
    this.#v *= Math.exp(-delta / 146)
    return true
  }
}
