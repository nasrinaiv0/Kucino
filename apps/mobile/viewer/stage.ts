import type { Object3D } from 'three'
import type { FileRef, ModelRef, Scene } from '../../../packages/contracts/scene.ts'
import { modelBytes } from './bytes.ts'
import { contentsOf, Tide } from './contents.ts'
import { type Fact, separate, survey } from './depart.ts'
import { effort } from './effort.ts'
import { Crossfade } from './fade.ts'
import { clearModel, degrees, Figure, inspect, type Part } from './figure.ts'
import { loadModel } from './load.ts'
import { mix, Transition } from './motion.ts'
import { Orbit } from './orbit.ts'
import { Shown } from './shown.ts'
import { type Grid, layout, type Rect } from './space.ts'
import { Spill } from './spill.ts'
import { type Item, type Shot, Spread, tilted } from './spread.ts'
import { breath, furnish, Studio } from './studio.ts'
import type { Motion } from './sway.ts'

type Events = {
  select: (index: number) => void
  page: (change: number) => void
  state: (name: Transition['state'], open: boolean) => void
  /** An ingredient is in its place, so its name may appear. */
  landed: (index: number) => void
  missing: (index: number) => void
  error: () => void
  reduced: () => boolean
  slide: (dx: number) => void
  release: (dx: number, velocity: number) => void
}
/** All the stage needs of a dish. With no ingredients it stays whole, and any drag turns it. */
export type Staged = Pick<Scene, 'quality' | 'camera' | 'ingredients' | 'vessel'> & {
  finished: FileRef & Pick<ModelRef, 'nodes'>
}
const inside = (x: number, y: number, b: Rect) => x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h
const blankRect = (): Rect => ({ x: 0, y: 0, w: 0, h: 0 })

const CALM = 380
/** Shadows thin out over this share of the canvas height at its edges, so they never end in a line. */
const FADE = 0.12
/** Spilt drops may come close to the edge, but never end there. */
const DROP_FADE = 14
/** How sharp the dish may be drawn. While it moves on a slow device it is drawn with fewer. */
const PIXELS = { lite: { ratio: 2.5, all: 1_300_000 }, full: { ratio: 3, all: 2_300_000 } } as const
/** So long after the page last scrolled, it counts as resting. */
const SCROLLED = 180
/** A finger that was just put down may be about to scroll, tap or turn. It has this long to say which. */
const TOUCHED = 320
const DROPS = { lite: 70, full: 150 } as const
/** A dish glides to where a finger let it go, in step with the picture sliding on the page. */
const GLIDE = 65
/** After a stalled frame the motion goes on from where it was, instead of skipping ahead. */
const LONGEST_FRAME = 50
/** With reduced motion the old picture waits this long at most for the new one to be complete. */
const FADE_WAIT = 600
function saving() {
  const nav: Navigator & { connection?: { saveData: boolean } } = navigator
  return !!nav.connection?.saveData
}
/** How many dots the resting picture has to a CSS pixel. */
function sharpness({ w, h }: Grid, quality: Staged['quality']) {
  const { ratio, all } = PIXELS[quality]
  return Math.min(devicePixelRatio || 1, ratio, Math.sqrt(all / (w * h)))
}
export class Stage {
  readonly timeline = new Transition()
  readonly orbit: Orbit
  #dish: Figure
  #parts: Part[]
  #facts: Fact[]
  #view: Studio
  #surface: HTMLCanvasElement
  #scene: Staged
  #grid: Grid
  #dots = devicePixelRatio
  #laid: ReturnType<typeof layout>
  #spread: Spread
  #selected = -1
  #page = 0
  #events: Events
  #items: Item[] = []
  #inFlight = new AbortController()
  #loading = ''
  #awaited = 0
  #state = ''
  #raf = 0
  #last = 0
  #at = 0
  #paused = false
  /** Nothing is drawn before the shaders are there, or the page would stand still for them. */
  #ready = false
  #prepared = false
  /** Whether the picture on the screen is finished, or on its way there. */
  #still = false
  #refining = false
  /** Something changed while drawing was paused. */
  #owed = false
  /** Until then the page has something better to do than refine a picture. */
  #busyUntil = 0
  #disposed = false
  #frames = 0
  #movedAt = 0
  #chased = false
  #settle = 0
  #failed = new Set<number>()
  #debug: boolean
  #framing = false
  #calm = 0
  #warmed = new Map<string, Promise<ArrayBuffer | null>>()
  #leaving = new AbortController()
  #dishBounds = blankRect()
  #tide: Tide
  #spill: Spill
  #fade: Crossfade
  #fadeBy = 0
  #fadeTimer = 0
  /** Where the page has moved the dish, in CSS pixels, and where it is heading. */
  #place = { at: 0, to: 0, held: false, pull: 0 }
  /** Whether a finger set the food moving. The app's own turns never spill anything. */
  #handled = false
  // Kept from frame to frame, so that drawing one makes nothing new.
  #frameRect = blankRect()
  #shown = new Shown()
  #shot: Shot = { w: 0, h: 0, ratio: 1, at: 0, still: false, plain: 1, chosen: 1, selected: -1, fade: 0 }
  #motions: [Motion, Motion] = [
    { x: 0, yaw: 0, tip: 0 },
    { x: 0, yaw: 0, tip: 0 },
  ]
  #noted = { yaw: Number.NaN, zoom: Number.NaN, pitch: Number.NaN }

  static async open(
    canvas: HTMLCanvasElement,
    scene: Staged,
    /** The finished dish, asked for before this code was here to read it. */
    bytes: Promise<ArrayBuffer>,
    grid: Grid,
    events: Events,
    signal: AbortSignal,
  ) {
    // The room is worked out while the model is still on its way.
    const small = scene.quality === 'lite'
    const [data] = await Promise.all([bytes, furnish(small)])
    const asset = await loadModel(data, true, signal)
    let studio: Studio | undefined
    let stage: Stage | undefined
    try {
      // Each of these keeps the page busy for a while, so it may answer a finger in between.
      await breath()
      studio = new Studio(canvas, small, false, [grid.w, grid.h, sharpness(grid, scene.quality)])
      await breath()
      const figure = new Figure(asset)
      await breath()
      signal.throwIfAborted()
      stage = new Stage(canvas, scene, grid, events, figure, studio)
      await breath()
      // The still picture stays until nothing is left that would hold up the first frame.
      await Promise.all([studio.prepare(), studio.upload(asset, signal)])
      signal.throwIfAborted()
      stage.#ready = true
      // Without this the dish still turns; it is only not refined.
      stage.#prepare().catch((error: unknown) => console.warn('Shaders', error))
      stage.redraw()
      return stage
    } catch (error) {
      if (stage) stage.dispose()
      else {
        studio?.dispose()
        clearModel(asset)
      }
      throw error
    }
  }
  private constructor(
    surface: HTMLCanvasElement,
    scene: Staged,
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
    const { parts, sizes } = separate(
      dish,
      scene.finished.nodes.filter((n) => !scene.vessel.includes(n)),
    )
    this.#parts = parts
    const contents = contentsOf(dish.asset, parts, dish.extent, dish.mid)
    this.#facts = survey(parts, sizes, contents.liquid, dish.extent)
    this.#laid = layout(grid, 0)
    this.#spread = new Spread(
      dish,
      parts,
      this.#facts,
      scene.ingredients,
      studio,
      this.#shown,
      this.#laid,
      this.#reject,
    )
    this.#time()
    this.#fade = new Crossfade(surface)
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
      turns: !scene.ingredients.length,
    })
    surface.addEventListener('webglcontextlost', this.#lost)
    this.orbit.intro()
    document.addEventListener('scroll', this.#scrolling, { capture: true, passive: true })
    document.addEventListener('pointerdown', this.#touching, { capture: true, passive: true })
  }
  /** What refining a resting picture needs, while the dish can already be turned. */
  async #prepare() {
    await this.#view.prepareDevelop()
    this.#prepared = true
    if (this.#disposed) return
    this.redraw()
  }
  /** The page comes first: the picture is refined only while nothing scrolls and no finger lands. */
  #wait(ms: number) {
    this.#busyUntil = Math.max(this.#busyUntil, performance.now() + ms)
  }
  #scrolling = () => this.#wait(SCROLLED)
  #touching = () => this.#wait(TOUCHED)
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
      for (const slot of this.#laid.slots) {
        if (!inside(x, y, slot.model)) continue
        this.#events.select(slot.index)
        return
      }
      this.toggle(false)
    } else if (inside(x, y, this.#dishBounds)) this.toggle(true)
  }
  /** The motion on this page has its own length. The clock keeps the share it had done. */
  #time() {
    const { span, settled } = this.#spread.plan
    this.timeline.fit(span)
    this.timeline.settled = settled
  }
  /** An ingredient that cannot be shown whole in its place is listed by name instead. */
  #reject = (index: number) => {
    if (this.#failed.has(index)) return
    this.#failed.add(index)
    this.#events.missing(index)
  }
  #call = (index: number) => this.#events.landed(index)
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
    // The sway keeps the last reading to compare with, so two take turns.
    this.#motions.reverse()
    const [now] = this.#motions
    now.x = place.at / scale
    now.yaw = this.orbit.yaw
    now.tip = place.pull
    sway.advance(ms, now)
    if (this.orbit.dragging || place.held) this.#handled = true
    else if (!sway.moving) this.#handled = false
    const { amount, side } = this.#tide.over
    if (amount > 0 && this.#handled) this.#spill.pour(amount, side, ms, sway.lean)
    this.#spill.advance(ms)
    return sway.moving || this.#spill.drops > 0 || place.at !== place.to
  }
  toggle(open: boolean) {
    if (!this.#scene.ingredients.length) return
    const still = this.#events.reduced()
    if (still && open !== this.timeline.open) this.#hold()
    this.timeline.target(open, still)
    if (open) this.#load()
    else this.#spread.hush()
    this.#publish()
    this.redraw()
  }
  /** With reduced motion: keeps the picture as it is, to fade it over the one that follows. */
  #hold() {
    if (!this.#ready || this.#paused || this.#disposed) return
    try {
      this.#draw(false)
      this.#fade.hold()
      this.#fadeBy = performance.now() + FADE_WAIT
      clearTimeout(this.#fadeTimer)
      // Only if models are still on their way by then. A finished fade must not wake the picture.
      this.#fadeTimer = window.setTimeout(() => {
        if (this.#fade.holding) this.redraw()
      }, FADE_WAIT)
    } catch {
      this.#fade.drop()
    }
  }
  update(grid: Grid, page: number, index: number) {
    // The page asks for this whenever a font arrives or a box is measured. A picture that is
    // the same is not drawn again, and above all not refined all over again.
    const changed = page !== this.#page || JSON.stringify(grid) !== JSON.stringify(this.#grid)
    const same = !changed && index === this.#selected && devicePixelRatio === this.#dots
    this.#dots = devicePixelRatio
    this.#grid = grid
    this.#page = page
    this.#selected = index
    if (changed) {
      this.#laid = layout(grid, page)
      this.#spread.lay(this.#laid, this.#items)
      this.#time()
    }
    if (this.timeline.open) this.#load()
    if (!same) this.redraw()
  }
  #clear() {
    this.#inFlight.abort()
    this.#loading = ''
    this.#awaited = 0
    for (const item of this.#items) clearModel(item.figure.pivot)
    this.#items = []
  }
  #load() {
    if (this.#paused || this.#disposed) return
    const { slots } = this.#laid
    const key = slots.map((s) => s.index).join('.')
    if (this.#loading === key) return
    this.#clear()
    this.#loading = key
    this.#awaited = slots.length
    this.#inFlight = new AbortController()
    const { signal } = this.#inFlight
    const queue = slots.map(({ index }, slot) => ({ index, slot }))
    // Each page is bounded. Limit decoders and texture uploads in flight.
    const next = async () => {
      while (queue.length && !signal.aborted) {
        const job = queue.shift()
        if (!job) return
        const { index, slot } = job
        const ref = this.#scene.ingredients[index]?.raw
        let root: Object3D | undefined
        try {
          if (!ref || this.#failed.has(index)) throw new Error('Unavailable ingredient')
          const model = await this.#fetch(ref, signal)
          root = model
          const figure = new Figure(model)
          root = figure.pivot
          // Its shaders too, or the dish would stop in mid-flight to wait for them.
          await Promise.all([this.#view.prepare(root), this.#view.upload(root, signal)])
          signal.throwIfAborted()
          this.#items.push({ figure, index, slot, born: performance.now() })
          this.#view.scene.add(figure.pivot)
          this.#awaited--
          this.redraw()
        } catch {
          if (root) clearModel(root)
          if (!signal.aborted) {
            this.#awaited--
            this.#failed.add(index)
            this.#events.missing(index)
            this.redraw()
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
  /** `gone` is a page that is no longer shown at all. What its picture holds cannot be relied on. */
  pause(paused: boolean, gone = document.hidden) {
    if (paused && (gone || this.#framing)) this.#owed = true
    if (this.#paused === paused) return
    this.#paused = paused
    this.#last = 0
    this.#chased = false
    if (paused) {
      cancelAnimationFrame(this.#raf)
      this.#raf = 0
      this.#framing = false
      clearTimeout(this.#calm)
      this.orbit.cancel()
      if (this.timeline.open && this.#items.length < this.#laid.slots.length) this.#clear()
    } else {
      if (this.timeline.open) this.#load()
      // A picture that was finished under a sheet, or out of sight, is still the right one, and
      // one that was being refined goes on from where it was.
      if (this.#owed || !(this.#still || this.#refining)) this.redraw()
      else if (this.#refining) this.#raf = requestAnimationFrame(this.#develop)
    }
  }
  redraw() {
    if (this.#paused) this.#owed = true
    if (!this.#ready || this.#paused || this.#disposed || this.#framing) return
    this.#owed = false
    this.#refining = false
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
    this.#at = at
    const still = this.#events.reduced()
    if (still) this.timeline.target(this.timeline.open, true)
    this.timeline.advance(Math.min(ms, LONGEST_FRAME))
    const inertia = this.orbit.advance(ms, at)
    const swinging = this.#swing(ms)
    const held = this.orbit.dragging || this.#place.held
    const moving = this.timeline.moving || inertia || held || swinging || this.#spread.arriving
    const tracking = this.#movedAt && at - this.#movedAt < 160
    // Between two moves of a finger any time can pass, so there only what a move had to wait counts.
    const { asked } = this.orbit
    this.orbit.asked = 0
    const late = this.#chased ? ms : asked ? Math.min(ms, performance.now() - asked) : 0
    if (late > 0) effort.seen(late)
    this.#chased = false
    if (moving) {
      this.#movedAt = at
      clearTimeout(this.#settle)
      this.#settle = window.setTimeout(() => this.redraw(), 180)
    }
    try {
      this.#draw(moving || !!tracking)
      if (this.timeline.open) this.#spread.cue(this.timeline.clock, this.#call)
      this.#publish()
    } catch {
      this.#events.error()
      return
    }
    // The picture kept for a fade goes once the new one is whole, or has kept it waiting too long.
    if (
      this.#fade.holding &&
      (!this.timeline.open || this.#awaited <= 0 || performance.now() >= this.#fadeBy)
    )
      this.#fade.release()
    if (this.timeline.moving || inertia || swinging || this.#spread.arriving) {
      this.#chased = true
      this.redraw()
    } else if (!held) {
      this.#last = 0
      if (!moving && !tracking) this.#beginDevelop()
    }
  }

  // The still dish sharpens over the next few frames, then drawing stops.
  #beginDevelop() {
    if (!this.#prepared) return
    if (!this.#view.canDevelop) {
      this.#mark(true)
      return
    }
    // A finger may be about to tap again, so leave it a moment before working.
    this.#calm = window.setTimeout(() => {
      if (this.#paused || this.#disposed || this.#framing) return
      this.#refining = true
      this.#view.startDevelop()
      this.#raf = requestAnimationFrame(this.#develop)
    }, CALM)
  }
  #develop = () => {
    this.#raf = 0
    if (this.#paused || this.#disposed) return
    const quiet = this.#busyUntil - performance.now()
    if (quiet > 0) {
      this.#view.waited(quiet)
      this.#calm = window.setTimeout(() => {
        if (!this.#framing) this.#raf = requestAnimationFrame(this.#develop)
      }, quiet)
      return
    }
    try {
      const done = this.#view.developStep()
      this.#frames++
      if (done) {
        this.#refining = false
        this.#mark(true)
      } else this.#raf = requestAnimationFrame(this.#develop)
    } catch {
      this.#events.error()
    }
  }

  #mark(still: boolean) {
    this.#still = still
    const host = this.#surface.parentElement
    if (host) host.dataset.still = String(still)
    if (still) this.#warm()
  }
  // Preserve headroom for the whole pinch range while fitting the dish at every angle.
  #magnify(base: number, max: number) {
    const { zoom } = this.orbit
    return zoom <= 1 ? base * zoom : mix(base, max, (zoom - 1) / (this.#scene.camera.maxZoom - 1))
  }
  #draw(active: boolean) {
    const { w, h } = this.#grid
    const { yaw } = this.orbit
    const clock = this.timeline.clock
    const p = this.timeline.progress
    const spread = this.#spread
    const view = this.#view
    const pitch = tilted(this.orbit.pitch, p)
    const ratio = sharpness(this.#grid, this.#scene.quality) * (active ? effort.share : 1)
    view.resize(w, h, ratio)
    const inset = w < 600 ? Math.max(27, Math.min(46, w * 0.105)) : 72
    const frame = this.#frameRect
    frame.x = inset
    frame.y = 3
    frame.w = w - 2 * inset
    frame.h = h - 6
    const pose = spread.stand(frame, yaw, pitch, this.#magnify(0.9, 0.994), clock, h)
    const bounds = this.#dish.apply(pose, w, h, this.#tide.sway.lean)
    const cooked = inspect(bounds, w, h, this.#dishBounds)
    const apart = clock >= spread.plan.span
    view.light(pose, bounds, (p < 0.32 || apart) && !active, apart)
    const laid = 1 - 0.43 * spread.aside
    if (this.#dish.ground) this.#dish.ground.lay(laid, w * ratio, h * ratio, h * ratio * FADE)
    else view.contact(0, cooked, pitch, laid, true)

    spread.empty(pose, clock, h)
    this.#tide.apply(yaw * degrees, 1)
    this.#spill.lay(w * ratio, h * ratio, DROP_FADE * ratio)
    // The first frame after idle has zero elapsed time, even when opening.
    if (!this.timeline.open && clock === 0 && this.#loading) this.#clear()
    this.#shown.count = 0
    this.#shown.keep(bounds, cooked, -1)
    const shot = this.#shot
    shot.w = w
    shot.h = h
    shot.ratio = ratio
    shot.at = this.#at
    shot.still = this.#events.reduced()
    shot.plain = this.#magnify(0.82, 0.95)
    shot.chosen = this.#magnify(0.91, 0.99)
    shot.selected = this.#selected
    shot.fade = h * ratio * FADE
    spread.serve(pose, clock, shot, this.#items)
    view.draw()
    this.#frames++
    this.#report(ratio)
  }
  /** Tells the page where the camera stands. Only what changed is written. */
  #report(ratio: number) {
    const host = this.#surface.parentElement
    if (!host) return
    const { yaw, zoom, pitch } = this.orbit
    const noted = this.#noted
    const turn = Math.round(yaw)
    const size = Number(zoom.toFixed(3))
    const rise = Math.round(pitch)
    if (noted.yaw !== turn) host.dataset.yaw = String(turn)
    if (noted.zoom !== size) host.dataset.zoom = String(size)
    if (noted.pitch !== rise) host.dataset.pitch = String(rise)
    noted.yaw = turn
    noted.zoom = size
    noted.pitch = rise
    if (!this.#debug) return
    const { slots, rails } = this.#laid
    const { render, memory } = this.#view.renderer.info
    const shown = this.#shown
    const plan = this.#spread.plan
    host.dataset.probe = JSON.stringify({
      projected: shown.rects.slice(0, shown.count),
      visible: shown.indexes.slice(0, shown.count).filter((index) => index >= 0),
      page: this.#page,
      pages: this.#grid.pages,
      slots: slots.map((s) => s.index),
      moveText: this.#grid.moveText,
      progress: this.timeline.progress,
      clock: this.timeline.clock,
      span: plan.span,
      cast: this.#facts.map(({ kind, height }, i) => ({
        name: this.#parts[i]?.node.name,
        kind,
        height: Number(height.toFixed(4)),
        start: plan.partStart[i],
      })),
      rails,
      labels: slots.flatMap((s) => (s.label ? [s.label] : [])),
      frames: this.#frames,
      dpr: ratio,
      time: performance.now(),
      calls: render.calls,
      triangles: render.triangles,
      memory,
      failed: [...this.#failed],
      swaying: this.#tide.sway.moving,
      drops: this.#spill.drops,
    })
  }
  dispose() {
    if (this.#disposed) return
    this.#disposed = true
    this.#leaving.abort()
    clearTimeout(this.#settle)
    clearTimeout(this.#calm)
    clearTimeout(this.#fadeTimer)
    this.#fade.drop()
    cancelAnimationFrame(this.#raf)
    this.#surface.removeEventListener('webglcontextlost', this.#lost)
    document.removeEventListener('scroll', this.#scrolling, true)
    document.removeEventListener('pointerdown', this.#touching, true)
    this.orbit.dispose()
    this.#clear()
    this.#spill.dispose()
    clearModel(this.#dish.pivot)
    this.#view.dispose()
  }
}
