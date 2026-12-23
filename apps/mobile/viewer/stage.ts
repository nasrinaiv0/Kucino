import { Box3, type Group, Vector3 } from 'three'
import type { ModelRef, Scene } from '../../../packages/contracts/scene.ts'
import { contentsOf, Tide } from './contents.ts'
import { clearModel, degrees, Figure, inspect, type Part, seen } from './figure.ts'
import { loadModel, modelBytes } from './load.ts'
import { mix, ramp, Transition } from './motion.ts'
import { Orbit } from './orbit.ts'
import { contains, type Grid, layout, overlaps, type Rect } from './space.ts'
import { Spill } from './spill.ts'
import { Studio } from './studio.ts'

type Events = {
  select: (index: number) => void
  page: (change: number) => void
  state: (name: Transition['state'], open: boolean) => void
  missing: (index: number) => void
  error: () => void
  reduced: () => boolean
  slide: (dx: number) => void
  release: (dx: number, velocity: number) => void
}
type Item = { figure: Figure; index: number }
const inside = (point: { x: number; y: number }, b: Rect) => contains(b, { ...point, w: 0, h: 0 })
function separate(figure: Figure, names: string[]): Part[] {
  figure.asset.updateWorldMatrix(true, true)
  const inverse = figure.asset.matrixWorld.clone().invert()
  return names.map((name) => {
    const node = figure.asset.getObjectByName(name)
    if (!node || node.parent !== figure.asset) throw new Error('Invalid assembly tree')
    const center = new Box3().setFromObject(node, true).getCenter(new Vector3()).applyMatrix4(inverse)
    return {
      node,
      center,
      start: node.position.clone(),
      scale: node.scale.clone(),
      turn: node.quaternion.clone(),
    }
  })
}

const CALM = 380
/** Shadows thin out over this share of the canvas height at its edges, so they never end in a line. */
const FADE = 0.12
/** Spilt drops may come close to the edge, but never end there. */
const DROP_FADE = 14
const DROPS = { lite: 70, full: 150 } as const
/** A dish glides to where a finger let it go, in step with the picture sliding on the page. */
const GLIDE = 65
function saving() {
  const nav: Navigator & { connection?: { saveData: boolean } } = navigator
  return !!nav.connection?.saveData
}
export class Stage {
  readonly timeline = new Transition()
  readonly orbit: Orbit
  #dish: Figure
  #parts: Part[]
  #view: Studio
  #surface: HTMLCanvasElement
  #scene: Scene
  #grid: Grid
  #selected = -1
  #page = 0
  #events: Events
  #items: Item[] = []
  #inFlight = new AbortController()
  #loading = ''
  #state = ''
  #raf = 0
  #last = 0
  #paused = false
  #disposed = false
  #resolution = 1
  #slow = 0
  #smooth = 0
  #frames = 0
  #movedAt = 0
  #settle = 0
  #failed = new Set<number>()
  #debug: boolean
  #framing = false
  #calm = 0
  #warmed = new Map<string, Promise<ArrayBuffer | null>>()
  #leaving = new AbortController()
  #dishBounds: Rect = { x: 0, y: 0, w: 0, h: 0 }
  #tide: Tide
  #spill: Spill
  /** Where the page has moved the dish, in CSS pixels, and where it is heading. */
  #place = { at: 0, to: 0, held: false, pull: 0 }
  /** Whether a finger set the food moving. The app's own turns never spill anything. */
  #handled = false

  static async open(
    canvas: HTMLCanvasElement,
    scene: Scene,
    grid: Grid,
    events: Events,
    signal: AbortSignal,
  ) {
    const data = await modelBytes(scene.finished, signal)
    const asset = await loadModel(data, true, signal)
    let studio: Studio | undefined
    try {
      studio = new Studio(canvas, scene.quality === 'lite')
      return new Stage(canvas, scene, grid, events, new Figure(asset), studio)
    } catch (error) {
      studio?.dispose()
      clearModel(asset)
      throw error
    }
  }
  private constructor(
    surface: HTMLCanvasElement,
    scene: Scene,
    grid: Grid,
    events: Events,
    dish: Figure,
    studio: Studio,
  ) {
    this.#view = studio
    this.#surface = surface
    this.#events = events
    this.#scene = scene
    this.#grid = grid
    this.#debug = new URLSearchParams(location.search).has('probe')
    this.#dish = dish
    this.#parts = separate(
      dish,
      scene.finished.nodes.filter((n) => !scene.vessel.includes(n)),
    )
    const contents = contentsOf(dish.asset, this.#parts, dish.extent, dish.mid)
    this.#tide = new Tide(contents, this.#parts)
    this.#spill = new Spill(contents.color, contents.body, contents.rim, DROPS[scene.quality])
    dish.pivot.add(this.#spill.root)
    studio.scene.add(dish.pivot)
    this.orbit = new Orbit(surface, scene.camera, {
      tap: (x, y) => this.#tap(x, y),
      redraw: () => this.redraw(),
      flip: () => this.toggle(!this.timeline.open),
      page: events.page,
      reduced: events.reduced,
      expanded: () => this.timeline.open,
      slide: events.slide,
      release: events.release,
    })
    surface.addEventListener('webglcontextlost', this.#lost)
    this.orbit.intro()
    this.redraw()
  }
  #lost = (event: Event) => {
    event.preventDefault()
    if (!this.#disposed) this.#events.error()
  }
  #tap(x: number, y: number) {
    if (this.timeline.moving) {
      this.toggle(!this.timeline.open)
      return
    }
    if (this.timeline.open) {
      const slot = layout(this.#grid, this.#page).slots.find((s) => inside({ x, y }, s.model))
      if (slot) {
        this.#events.select(slot.index)
        return
      }
      this.toggle(false)
    } else if (inside({ x, y }, this.#dishBounds)) this.toggle(true)
  }
  #publish() {
    const next = this.timeline.state
    if (next === this.#state) return
    this.#state = next
    this.#events.state(next, this.timeline.open)
  }
  /**
   * The page moves the whole picture. The stage only needs to know, so the food can react:
   * `pull` is how far past a normal swipe the finger went, from -1 to 1.
   */
  carry(to: number, held: boolean, pull = 0) {
    this.#place.to = to
    this.#place.held = held
    this.#place.pull = pull
    if (held) this.#place.at = to
    this.redraw()
  }
  /** Moves the food and any drops. Returns true while something still swings or falls. */
  #swing(ms: number) {
    const place = this.#place
    const { sway } = this.#tide
    if (this.#events.reduced() || this.timeline.open || this.timeline.moving) {
      sway.calm()
      sway.release()
      this.#spill.clear()
      return false
    }
    place.at = mix(place.to, place.at, Math.exp(-ms / GLIDE))
    if (Math.abs(place.at - place.to) < 0.2) place.at = place.to
    const scale = this.#dish.pivot.scale.x || 1
    sway.advance(ms, { x: place.at / scale, yaw: this.orbit.yaw, tip: place.pull })
    if (this.orbit.dragging || place.held) this.#handled = true
    else if (!sway.moving) this.#handled = false
    const { amount, side } = this.#tide.over
    if (amount > 0 && this.#handled) this.#spill.pour(amount, side, ms, sway.lean)
    this.#spill.advance(ms)
    return sway.moving || this.#spill.drops > 0 || place.at !== place.to
  }
  toggle(open: boolean) {
    this.timeline.target(open, this.#events.reduced())
    if (open) this.#load()
    this.#publish()
    this.redraw()
  }
  update(grid: Grid, page: number, index: number) {
    this.#grid = grid
    this.#page = page
    this.#selected = index
    if (this.timeline.open) this.#load()
    this.redraw()
  }
  #clear() {
    this.#inFlight.abort()
    this.#loading = ''
    for (const item of this.#items) clearModel(item.figure.pivot)
    this.#items = []
  }
  #load() {
    if (this.#paused || this.#disposed) return
    const { slots } = layout(this.#grid, this.#page)
    const key = slots.map((s) => s.index).join('.')
    if (this.#loading === key) return
    this.#clear()
    this.#loading = key
    this.#inFlight = new AbortController()
    const { signal } = this.#inFlight
    const queue = slots.slice()
    // Each page is bounded. Limit decoders and texture uploads in flight.
    const next = async () => {
      while (queue.length && !signal.aborted) {
        const slot = queue.shift()
        if (!slot) return
        const { index } = slot
        const ref = this.#scene.ingredients[index]?.raw
        let root: Group | undefined
        try {
          if (!ref || this.#failed.has(index)) throw new Error('Unavailable ingredient')
          root = await this.#fetch(ref, signal)
          const figure = new Figure(root)
          this.#items.push({ figure, index })
          this.#view.scene.add(figure.pivot)
          this.redraw()
        } catch {
          if (root) clearModel(root)
          if (!signal.aborted) {
            this.#failed.add(index)
            this.#events.missing(index)
          }
        }
      }
    }
    void next()
    void next()
  }
  // Fetched while the dish rests, so the bowl never stands empty after a tap.
  #warm() {
    if (this.#warmed.size || this.timeline.open || saving()) return
    for (const { index } of layout(this.#grid, 0).slots) {
      const ref = this.#scene.ingredients[index]?.raw
      if (ref)
        this.#warmed.set(
          ref.sha256,
          modelBytes(ref, this.#leaving.signal).catch(() => null),
        )
    }
  }
  async #fetch(ref: ModelRef, signal: AbortSignal) {
    const bytes = (await this.#warmed.get(ref.sha256)) ?? (await modelBytes(ref, signal))
    return loadModel(bytes, false, signal)
  }
  pause(paused: boolean) {
    if (this.#paused === paused) return
    this.#paused = paused
    this.#last = 0
    if (paused) {
      cancelAnimationFrame(this.#raf)
      this.#raf = 0
      this.#framing = false
      clearTimeout(this.#calm)
      this.orbit.cancel()
      if (this.timeline.open && this.#items.length < layout(this.#grid, this.#page).slots.length)
        this.#clear()
    } else {
      if (this.timeline.open) this.#load()
      this.redraw()
    }
  }
  redraw() {
    if (this.#paused || this.#disposed || this.#framing) return
    // A new frame always replaces one that was only refining the still picture.
    cancelAnimationFrame(this.#raf)
    clearTimeout(this.#calm)
    this.#framing = true
    // At once, not with the next frame: until then the picture shown is already out of date.
    this.#mark(false)
    this.#raf = requestAnimationFrame(this.#frame)
  }
  #frame = (at: number) => {
    this.#raf = 0
    this.#framing = false
    const ms = this.#last ? at - this.#last : 0
    this.#last = at
    if (this.#events.reduced()) this.timeline.target(this.timeline.open, true)
    this.timeline.advance(ms)
    const inertia = this.orbit.advance(ms, at)
    const swinging = this.#swing(ms)
    const held = this.orbit.dragging || this.#place.held
    const moving = this.timeline.moving || inertia || held || swinging
    const tracking = this.#movedAt && at - this.#movedAt < 160
    if (tracking && ms > 0 && ms < 300) {
      this.#slow = ms > 25 ? this.#slow + 1 : 0
      this.#smooth = ms < 19 ? this.#smooth + 1 : 0
      if (this.#slow >= 3) {
        this.#resolution = Math.max(0.54, this.#resolution * 0.8)
        this.#slow = 0
      }
      if (this.#smooth >= 45) {
        this.#resolution = Math.min(1, this.#resolution + 0.1)
        this.#smooth = 0
      }
    }
    if (moving) {
      this.#movedAt = at
      clearTimeout(this.#settle)
      this.#settle = window.setTimeout(() => this.redraw(), 180)
    }
    try {
      this.#draw(moving || !!tracking)
      this.#publish()
    } catch {
      this.#events.error()
      return
    }
    if (this.timeline.moving || inertia || swinging) this.redraw()
    else if (!held) {
      this.#last = 0
      if (!moving && !tracking) this.#beginDevelop()
    }
  }

  // The still dish sharpens over the next few frames, then drawing stops.
  #beginDevelop() {
    if (!this.#view.canDevelop) {
      this.#mark(true)
      return
    }
    // A finger may be about to tap again, so leave it a moment before working.
    this.#calm = window.setTimeout(() => {
      if (this.#paused || this.#disposed || this.#framing) return
      this.#view.startDevelop()
      this.#raf = requestAnimationFrame(this.#develop)
    }, CALM)
  }
  #develop = () => {
    this.#raf = 0
    if (this.#paused || this.#disposed) return
    try {
      const done = this.#view.developStep()
      this.#frames++
      if (done) this.#mark(true)
      else this.#raf = requestAnimationFrame(this.#develop)
    } catch {
      this.#events.error()
    }
  }

  #mark(still: boolean) {
    const host = this.#surface.parentElement
    if (host) host.dataset.still = String(still)
    if (still) this.#warm()
  }
  #draw(active: boolean) {
    const { w, h } = this.#grid
    const { slots, plate, rails } = layout(this.#grid, this.#page)
    const { pitch, yaw, zoom } = this.orbit
    const p = this.timeline.progress
    const view = this.#view
    const lite = this.#scene.quality === 'lite'
    const ratio =
      Math.min(devicePixelRatio || 1, lite ? 2 : 2.5, Math.sqrt((lite ? 900000 : 1450000) / (w * h))) *
      (active ? this.#resolution : 1)
    view.resize(w, h, ratio)
    const inset = w < 600 ? Math.max(27, Math.min(46, w * 0.105)) : 72
    const frame = { x: inset, y: 3, w: w - 2 * inset, h: h - 6 }
    // Preserve headroom for the whole pinch range while fitting the dish at every angle.
    const magnify = (base: number, max: number) =>
      zoom <= 1 ? base * zoom : mix(base, max, (zoom - 1) / (this.#scene.camera.maxZoom - 1))
    const fill = magnify(0.9, 0.994)
    const main = this.#dish.pose(frame, yaw, pitch, fill)
    const small = this.#dish.pose(plate, yaw, pitch, 0.94)
    const shrink = ramp(p, 0.28, 0.88)
    const pose = {
      ...main,
      x: mix(main.x, small.x, shrink),
      y: mix(main.y, small.y, shrink),
      scale: mix(main.scale * (1 - 0.024 * Math.sin(ramp(p, 0, 0.16) * Math.PI)), small.scale, shrink),
    }
    const { sway } = this.#tide
    const bounds = this.#dish.apply(pose, w, h, sway.lean)
    const cooked = inspect(bounds, w, h)
    this.#dishBounds = cooked
    const apart = p === 1
    view.light(pose, bounds, (p < 0.32 || apart) && !active, apart)
    const laid = 1 - 0.43 * shrink
    if (this.#dish.ground) this.#dish.ground.lay(laid, w * ratio, h * ratio, h * ratio * FADE)
    else view.contact(0, cooked, pitch, laid, true)

    // Move authored nodes about their own centers. No accumulated transforms,
    // unbounded physics or inferred changes to the published recipe.
    const hide = ramp(p, 0.16, 0.57)
    const lift = Math.sin(Math.PI * ramp(p, 0.035, 0.57))
    const radius = this.#dish.radius
    for (const part of this.#parts) {
      const { node, start, scale, center } = part
      node.visible = hide < 0.9999
      node.scale.copy(scale).multiplyScalar(1 - hide)
      node.position.copy(start).lerp(center, hide)
      node.position.x += (center.x - this.#dish.mid.x) * lift * 0.22
      node.position.z += (center.z - this.#dish.mid.z) * lift * 0.22
      node.position.y += lift * 0.24 * radius
    }
    this.#tide.apply(yaw * degrees, 1)
    this.#spill.lay(w * ratio, h * ratio, DROP_FADE * ratio)
    const boxes = [bounds]
    const projected = [cooked]
    const visible = this.#debug ? ([] as number[]) : null
    const labels = slots.flatMap((s) => (s.label ? [s.label] : []))
    // The first frame after idle has zero elapsed time, even when opening.
    if (!this.timeline.open && p === 0 && this.#loading) this.#clear()
    for (const { index, figure } of this.#items) {
      const slot = slots.find((item) => item.index === index)
      if (!slot || p <= 0.2) {
        figure.pivot.visible = false
        continue
      }
      const binding = this.#scene.ingredients[index]
      const part = this.#parts.find((x) => binding?.cookedNodes.includes(x.node.name))
      const start = part
        ? seen(part.center.clone().sub(this.#dish.mid), yaw, pitch).multiplyScalar(main.scale * 0.77)
        : new Vector3()
      const travel = ramp(p, 0.23 + 0.04 * (index % 3), 0.94)
      const scale = ramp(p, 0.2, 0.64)
      const selected = this.#selected === index
      const raw = figure.pose(slot.model, yaw, pitch, selected ? magnify(0.91, 0.99) : magnify(0.82, 0.95))
      raw.x = mix(main.x + start.x, raw.x, travel)
      raw.y = mix(main.y - start.y, raw.y, travel) - Math.sin(travel * Math.PI) * Math.min(h * 0.13, 25)
      raw.scale *= scale
      // Each piece tumbles once in flight and lands square, so the labelled view is exact.
      raw.yaw += (1 - travel) * (index % 2 ? 210 : -210)
      figure.pivot.visible = true
      const box = figure.apply(raw, w, h)
      const projectedBox = inspect(box, w, h)
      // Orthographic projection is conservative even for rotating, concave
      // ingredients. Reject occlusion rather than drawing a hidden ingredient.
      if (
        p === 1 &&
        (!contains(slot.model, projectedBox) ||
          boxes.some((b) => b.intersectsBox(box)) ||
          [...projected, ...labels, ...rails].some((rect) => overlaps(projectedBox, rect)))
      ) {
        figure.pivot.visible = false
        if (!this.#failed.has(index)) {
          this.#failed.add(index)
          this.#events.missing(index)
        }
        continue
      }
      boxes.push(box)
      projected.push(projectedBox)
      visible?.push(index)
      if (figure.ground) figure.ground.lay(travel, w * ratio, h * ratio, h * ratio * FADE)
      else view.contact(boxes.length - 1, projectedBox, pitch, travel * 0.72)
    }
    view.draw()
    this.#frames++
    const host = this.#surface.parentElement
    if (!host) return
    host.dataset.yaw = String(Math.round(yaw))
    host.dataset.zoom = String(Number(zoom.toFixed(3)))
    host.dataset.pitch = String(Math.round(pitch))
    if (this.#debug) {
      const { render, memory } = view.renderer.info
      host.dataset.probe = JSON.stringify({
        projected,
        visible,
        page: this.#page,
        pages: this.#grid.pages,
        slots: slots.map((s) => s.index),
        moveText: this.#grid.moveText,
        progress: p,
        rails,
        labels,
        frames: this.#frames,
        dpr: ratio,
        time: performance.now(),
        calls: render.calls,
        triangles: render.triangles,
        memory,
        failed: [...this.#failed],
        swaying: sway.moving,
        drops: this.#spill.drops,
      })
    }
  }
  dispose() {
    if (this.#disposed) return
    this.#disposed = true
    this.#leaving.abort()
    clearTimeout(this.#settle)
    clearTimeout(this.#calm)
    cancelAnimationFrame(this.#raf)
    this.#surface.removeEventListener('webglcontextlost', this.#lost)
    this.orbit.dispose()
    this.#clear()
    this.#spill.dispose()
    clearModel(this.#dish.pivot)
    this.#view.dispose()
  }
}
