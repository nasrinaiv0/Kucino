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
}
const span = (points: Map<number, Point>) => {
  const [a, b] = points.values()
  return a && b ? Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) : 1
}

export class Orbit {
  yaw = 0
  pitch = 40
  zoom = 1
  #defaults: Scene['camera']
  #input: Input
  #surface: HTMLCanvasElement
  #points = new Map<number, Point>()
  #intent = new PointerIntent()
  #v = 0
  #reset: { yaw: number; pitch: number; zoom: number; at: number } | null = null
  #pending: Point | null = null
  #delay = 0
  #events = new AbortController()
  #swipe: Point | null = null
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
        if (e.ctrlKey || e.metaKey) return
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
    this.#swipe = null
    this.#reset = null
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
    this.#swipe =
      this.#points.size === 1 && this.#input.expanded() && p.y > this.#surface.clientHeight * 0.67 ? p : null
    this.#v = 0
    this.#reset = null
    if (this.#points.size > 1) {
      this.#swipe = null
      clearTimeout(this.#delay)
      this.#pending = null
    }
  }
  #drag = (event: PointerEvent) => {
    const point = this.#points.get(event.pointerId)
    if (!point) return
    const next = this.#point(event)
    const before = span(this.#points)
    this.#points.set(event.pointerId, next)
    this.#intent.move(event.pointerId, next.x, next.y)
    if (!this.#intent.moved) return
    clearTimeout(this.#delay)
    this.#pending = null
    if (this.#points.size >= 2) {
      this.adjust(0, 0, span(this.#points) / before)
      return
    }
    if (this.#swipe) {
      if (Math.abs(next.y - this.#swipe.y) < 30) return
      this.#swipe = null
    }
    const dx = ((next.x - point.x) * 270) / Math.max(300, Math.min(540, this.#surface.clientWidth))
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
    if (this.#swipe && Math.abs(next.x - this.#swipe.x) > 38)
      this.#input.page(Math.sign(this.#swipe.x - next.x))
    this.#swipe = null
    if (!tap) {
      this.#input.redraw()
      return
    }
    clearTimeout(this.#delay)
    const last = this.#pending
    if (last && next.at - last.at <= 280 && Math.hypot(next.x - last.x, next.y - last.y) < 36) {
      this.reset()
      return
    }
    if (last) this.#input.tap(last.x, last.y)
    this.#pending = next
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
  reset() {
    this.cancel()
    const config = this.#defaults
    const delta = ((this.yaw - config.yaw + 540) % 360) - 180
    if (this.#input.reduced()) {
      this.yaw = config.yaw
      this.pitch = config.elevation
      this.zoom = 1
    } else
      this.#reset = { yaw: config.yaw + delta, pitch: this.pitch, zoom: this.zoom, at: performance.now() }
    this.#input.redraw()
  }
  get dragging() {
    return this.#points.size > 0 && this.#intent.moved
  }
  advance(ms: number, at: number) {
    const reset = this.#reset
    if (reset) {
      const t = ramp(at - reset.at, 0, 360)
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
