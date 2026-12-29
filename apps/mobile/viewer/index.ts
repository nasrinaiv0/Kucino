import type { Scaled } from '../../../packages/contracts/cooking.ts'
import type { FileRef, Scene } from '../../../packages/contracts/scene.ts'
import { ChevronLeft, ChevronRight, Cube, ForkKnife, Stack } from '../icons.ts'
import { glass } from '../shell/material.ts'
import {
  announce,
  button,
  el,
  fill,
  icon,
  local,
  modalOpen,
  pressed,
  reduced,
  steamWanted,
  t,
} from '../ui.ts'
import { airOf } from './airs.ts'
import { checkBindings, modelBytes } from './bytes.ts'
import { arrive, leave } from './cue.ts'
import { ramp, type Transition } from './motion.ts'
import { type Grid, layout, plan, type Rect } from './space.ts'
import type { Stage } from './stage.ts'
import { Steam } from './steam.ts'
import { still } from './still.ts'
import { quality } from './tier.ts'

type Dish = { id: string; title: string; image: string | null }
type Options = {
  select: (index: number, fromViewer: boolean) => void
  fallback: (message: string) => void
  step: (delta: number) => void
  previous: Dish | null
  next: Dish | null
  position: { index: number; total: number }
  /** Something to press in the corner across from "Ingredients", while the dish is whole. */
  mark: HTMLElement | null
}
// A dish changes after a deliberate drag or a quick flick.
const COMMIT_SHARE = 0.22
const FLICK = 0.35
const SETTLE_MS = 300
/** Vapour keeps rising while it fades from a dish that is being taken apart. */
const STEAM_LEAVES = 420
/** The neighbouring dishes come back softly once this one is whole again. */
const NEIGHBOURS = { duration: 260, easing: 'ease-out' } as const
const unavailable = () => t('3D unavailable', 'Walang 3D', '3D non disponibile')
const explore = () => t('Ingredients', 'Mga sangkap', 'Ingredienti')
const reassemble = () => t('Back to dish', 'Ibalik ang putahe', 'Torna al piatto')
const instructions = () =>
  t(
    'Swipe sideways for another dish. Drag with two fingers to rotate and pinch to zoom. Tap to see ingredients. Keyboard: arrows, plus, minus, Enter.',
    'Mag-swipe pakaliwa o pakanan para sa ibang putahe. Dalawang daliri para umikot at mag-zoom. I-tap para sa sangkap. Keyboard: mga arrow, plus, minus, Enter.',
    'Scorri di lato per un altro piatto. Con due dita ruota e ingrandisci. Tocca per gli ingredienti. Tastiera: frecce, più, meno, Invio.',
  )
const place = (node: HTMLElement, box: Rect) => {
  node.style.width = `${box.w}px`
  node.style.height = `${box.h}px`
  node.style.left = `${box.x}px`
  node.style.top = `${box.y}px`
}
function pin(b: HTMLButtonElement, label: string) {
  b.setAttribute('aria-label', label)
  b.title = label
}
function thumb(id: string, file: FileRef | null, alt: string) {
  const fallback = el('div', 'preview')
  if (file) fallback.append(still(id, file.url, alt))
  return fallback
}

export class Viewer {
  readonly root = el('section', 'viewer')
  #canvas = el('canvas', 'turntable')
  #fallback: HTMLElement
  #hud = el('div', 'hud')
  #pager = el('div', 'pages')
  #controls = el('div', 'viewer-controls')
  #notice = el('div', 'viewer-notice')
  #track: { side: number; image: HTMLElement }[] = []
  #peeks: HTMLButtonElement[] = []
  #position = el('div', 'position')
  #moving = 0
  #touch: { x: number; y: number } | null = null
  #explode: HTMLButtonElement
  #prev: HTMLButtonElement
  #next: HTMLButtonElement
  #options: Options
  #scaled: Scaled
  #grid: Grid | null = null
  #page = 0
  #selected = -1
  /** The size of letters for which the names went over to the list, or nothing while they are here. */
  #listed = ''
  #missing = new Set<number>()
  #stage: Stage | null = null
  #intersect = true
  #observer: ResizeObserver
  #visible: IntersectionObserver
  #abort = new AbortController()
  #pending = false
  #unavailable = false
  #started = false
  #loading = false
  #everOpened = false
  #remembered = new Map<number, number>()
  #expires = 0
  #sheet = false
  #timer = 0
  #steam: Steam | null = null
  #steamUntil = 0
  #steamTimer = 0
  #wasOpen = false
  #neighbours = el('div', 'track')
  /** Names on show, by ingredient, and the ingredients that have landed since the dish opened. */
  #cues = new Map<number, HTMLButtonElement>()
  #landed = new Set<number>()

  constructor(data: Scaled, preview: FileRef | null, options: Options) {
    this.#options = options
    this.#scaled = data
    this.#fallback = thumb(data.recipe.id, preview, local(data.recipe.title))
    const { root } = this
    root.dataset.state = 'LOADING'
    root.setAttribute('aria-label', t('Interactive dish', 'Pagkain sa 3D', 'Piatto interattivo'))
    this.#notice.setAttribute('role', 'status')
    this.#pager.setAttribute('aria-hidden', 'true')
    this.#explode = button(
      'explode',
      explore(),
      () => this.toggle(!this.expanded),
      icon(Cube, 19),
      el('span', '', explore()),
    )
    this.#prev = button(
      'glass prev',
      t('Previous group', 'Nakaraang pangkat', 'Gruppo precedente'),
      () => this.#turn(-1),
      icon(ChevronLeft, 24),
    )
    this.#next = button(
      'glass next',
      t('Next group', 'Susunod na pangkat', 'Gruppo successivo'),
      () => this.#turn(1),
      icon(ChevronRight, 24),
    )
    this.#controls.append(this.#explode, glass(this.#prev), glass(this.#next))
    if (options.mark) this.#controls.append(options.mark)
    const stage = this.#neighbours
    for (const side of [-1, 1]) {
      const dish = side < 0 ? options.previous : options.next
      if (!dish) continue
      const image = el('div', `neighbor ${side < 0 ? 'before' : 'after'}`)
      image.setAttribute('aria-hidden', 'true')
      if (dish.image) image.append(still(dish.id, dish.image))
      stage.append(image)
      this.#track.push({ side, image })
      const name = fill(
        side < 0
          ? t('Previous dish: {dish}', 'Naunang putahe: {dish}', 'Piatto precedente: {dish}')
          : t('Next dish: {dish}', 'Susunod na putahe: {dish}', 'Piatto successivo: {dish}'),
        { dish: dish.title },
      )
      const peek = button(`peek ${side < 0 ? 'before' : 'after'}`, name, () => this.#commit(side))
      this.#peeks.push(peek)
      this.#controls.append(peek)
    }
    this.#position.setAttribute('aria-hidden', 'true')
    for (let i = 0; i < options.position.total; i++)
      this.#position.append(el('i', i === options.position.index ? 'current' : ''))
    root.append(
      stage,
      this.#fallback,
      this.#canvas,
      this.#hud,
      this.#pager,
      this.#position,
      this.#controls,
      this.#notice,
    )
    this.#swipeWhileLoading()
    const description = el('span', 'sr', instructions())
    description.id = 'view-controls'
    this.#canvas.setAttribute('aria-describedby', description.id)
    this.#canvas.setAttribute('role', 'button')
    this.#canvas.setAttribute('aria-label', `${local(data.recipe.title)}. ${explore()}`)
    this.#canvas.tabIndex = -1
    this.#vapour()
    root.append(description)
    this.#observer = new ResizeObserver(() => this.#arrange())
    this.#observer.observe(root)
    const probe = el('span', 'size-probe')
    root.append(probe)
    this.#observer.observe(probe)
    this.#visible = new IntersectionObserver((entries) => {
      this.#intersect = !!entries.at(-1)?.isIntersecting
      this.#visibility()
    })
    this.#visible.observe(root)
    const { signal } = this.#abort
    document.addEventListener('visibilitychange', this.#visibility, { signal })
    window.addEventListener('pagehide', this.#hide, { signal })
    window.addEventListener('pageshow', this.#visibility, { signal })
    document.addEventListener(
      'sheet-open',
      () => {
        this.#sheet = true
        this.#visibility()
      },
      { signal },
    )
    document.addEventListener(
      'sheet-closed',
      () => {
        this.#sheet = false
        this.#visibility()
      },
      { signal },
    )
    document.addEventListener('steam-changed', () => this.#vapour(), { signal })
    reduced.addEventListener(
      'change',
      () => {
        this.#stage?.redraw()
        this.#breathe()
      },
      { signal },
    )
    document.fonts.addEventListener('loadingdone', () => this.#arrange(), { signal })
  }
  #vapour() {
    this.#steam?.dispose()
    this.#steam = null
    const air = airOf(this.#scaled.recipe.id)
    if (!air || !steamWanted()) return
    this.#steam = new Steam(air, quality())
    this.root.append(this.#steam.root)
    this.#steam.resize(this.root.clientWidth, this.root.clientHeight)
    this.#breathe()
  }
  /** Vapour drifts while the whole dish is on screen, and for a moment as it is taken apart. */
  #breathe() {
    const whole = this.root.dataset.state === 'ASSEMBLED' && !this.#pending
    const leaving = performance.now() < this.#steamUntil && !reduced.matches
    if ((whole || leaving) && !this.#away) this.#steam?.run(!reduced.matches)
    else this.#steam?.stop()
  }
  get #away() {
    return document.hidden || this.#sheet || modalOpen() || !this.#intersect
  }
  // Until the 3D stage takes over, the still image can already be swiped.
  #swipeWhileLoading() {
    const { signal } = this.#abort
    this.root.addEventListener(
      'pointermove',
      (e) => {
        if (e.buttons) this.#steam?.blow(e.movementX)
      },
      { signal, passive: true },
    )
    const canvas = this.#canvas
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        this.#touch = this.#stage || !e.isPrimary ? null : { x: e.clientX, y: e.clientY }
      },
      { signal },
    )
    canvas.addEventListener(
      'pointerup',
      (e) => {
        const from = this.#touch
        this.#touch = null
        if (!from || this.#stage) return
        const dx = e.clientX - from.x
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - from.y) * 1.15)
          this.#commit(Math.sign(-dx))
      },
      { signal },
    )
  }
  #offset(dx: number) {
    const width = this.root.clientWidth
    if (!width) return
    const shift = Math.max(-width, Math.min(width, dx))
    this.#canvas.style.translate = `${shift}px 0`
    if (this.#steam) this.#steam.root.style.translate = `${shift}px 0`
    this.#fallback.style.translate = `${shift}px 0`
    // The dish stays clear while it is held, so what happens in it can be seen.
    const fade = String(1 - 0.85 * ramp(Math.abs(shift) / width, 0.3, 1))
    this.#canvas.style.filter = shift ? `opacity(${fade})` : ''
    for (const { side, image } of this.#track) {
      const near = Math.max(0, Math.min(1, (-side * shift) / width))
      image.style.setProperty('--near', String(near))
    }
  }
  /** The broth and food feel every move. Pulled past a swipe, the dish tips. */
  #slide = (dx: number) => {
    if (this.#moving || reduced.matches) return
    this.root.classList.add('dragging')
    // Resist where there is no dish to reach.
    const blocked = !this.#track.some(({ side }) => side === Math.sign(-dx))
    const shift = blocked ? dx * 0.18 : dx
    this.#offset(shift)
    const pull = Math.abs(dx) / Math.max(1, this.root.clientWidth)
    this.#stage?.carry(shift, true, Math.sign(dx) * ramp(pull, COMMIT_SHARE * 1.4, 0.72))
  }
  #release = (dx: number, velocity: number) => {
    if (this.#moving) return
    this.root.classList.remove('dragging')
    const side = Math.sign(-dx)
    const far = Math.abs(dx) > this.root.clientWidth * COMMIT_SHARE
    const flick = Math.abs(velocity) > FLICK && Math.sign(velocity) === Math.sign(dx) && Math.abs(dx) > 24
    if (side && (far || flick) && this.#track.some((n) => n.side === side)) this.#commit(side)
    else {
      this.#offset(0)
      this.#stage?.carry(0, false)
    }
  }
  #commit(side: number) {
    if (this.#moving || this.#abort.signal.aborted) return
    if (reduced.matches) {
      this.#options.step(side)
      return
    }
    this.#moving = window.setTimeout(() => {
      this.#moving = 0
      if (!this.#abort.signal.aborted) this.#options.step(side)
    }, SETTLE_MS)
    this.root.classList.remove('dragging')
    this.#offset(-side * this.root.clientWidth)
    this.#stage?.carry(-side * this.root.clientWidth, false)
  }
  #hide = () => this.#stage?.pause(true, true)
  #visibility = () => {
    const paused = this.#away
    this.#breathe()
    this.#stage?.pause(paused)
    if (!paused && !this.#started && this.#grid) void this.#start()
  }
  #measure = (width: number) => {
    if (width < 8) return Infinity
    const previous = this.#remembered.get(width)
    if (previous !== undefined) return previous
    const column = el('div', 'measure')
    column.style.width = `${width}px`
    const nodes = this.#scaled.lines.map((_, index) => this.#label(index, false))
    column.append(...nodes)
    this.root.append(column)
    const height = Math.ceil(Math.max(44, ...nodes.map((n) => n.getBoundingClientRect().height))) + 2
    this.#remembered.set(width, height)
    column.remove()
    return height
  }
  #label(index: number, live = true) {
    const line = this.#scaled.lines[index]
    if (!line) throw new Error('Unbound label')
    const node = button(
      'label',
      null,
      () => this.select(index, true),
      el('strong', '', line.label),
      el('span', '', line.measurement),
    )
    node.dataset.index = String(index)
    pressed(node, this.#selected === index)
    if (!live) node.tabIndex = -1
    return node
  }
  #arrange() {
    const w = this.root.clientWidth,
      h = this.root.clientHeight
    if (!w || !h || this.#abort.signal.aborted) return
    this.#steam?.resize(w, h)
    this.root.dataset.shape = w / h >= 4 ? 'wide' : w / h >= 2.1 ? 'mid' : 'phone'
    this.#remembered.clear()
    const before = this.#grid
    const first = (before?.count ?? 0) * this.#page
    this.#grid = plan(w, h, this.#scaled.lines.length, this.#measure)
    this.#page = Math.floor((this.#selected >= 0 ? this.#selected : first) / this.#grid.count)
    this.#stage?.update(this.#grid, this.#page, this.#selected)
    this.#paint()
    this.#visibility()
  }
  async #start() {
    if (this.#started || this.#abort.signal.aborted || !this.#grid) return
    this.#started = true
    this.#loading = true
    const { signal } = this.#abort
    const { recipe } = this.#scaled
    const tier = quality()
    this.root.dataset.tier = tier
    const timeout = window.setTimeout(() => {
      if (this.#loading && !signal.aborted) this.#failure()
    }, 24000)
    try {
      if (!window.WebGL2RenderingContext || !crypto.subtle) throw new Error('Unsupported browser')
      const sceneURL = `/v1/recipes/${recipe.id}/versions/${recipe.version}/scene?tier=${tier}`
      const told = fetch(sceneURL, { signal, cache: 'no-store' }).then(async (res) => {
        if (!res.ok) throw new Error('Unavailable scene')
        const scene: Scene = await res.json()
        checkBindings(scene, recipe)
        const bytes = modelBytes(scene.finished, signal)
        // Whoever waits for it hears of a failure. Until then nobody does, and that is no error.
        bytes.catch(() => {})
        return { scene, bytes }
      })
      const [{ scene, bytes }, { Stage }] = await Promise.all([told, import('./stage.ts')])
      if (signal.aborted || this.#unavailable) return
      const view = await Stage.open(
        this.#canvas,
        scene,
        bytes,
        this.#grid,
        {
          select: (index) => this.select(index, true),
          page: (delta) => this.#turn(delta),
          state: this.#state,
          landed: this.#land,
          reduced: () => reduced.matches,
          slide: this.#slide,
          release: this.#release,
          missing: (index) => {
            this.#missing.add(index)
            this.#paint()
          },
          error: () => this.#failure(),
        },
        signal,
      )
      if (signal.aborted || this.#unavailable) {
        view.dispose()
        return
      }
      this.#stage = view
      view.update(this.#grid, this.#page, this.#selected)
      this.#visibility()
      if (this.#pending) view.toggle(true)
      const expires = scene.rights.expiresAt
      if (expires !== null)
        this.#expires = window.setTimeout(() => this.#failure(), Math.max(0, expires - Date.now()))
    } catch {
      if (!signal.aborted) this.#failure()
    } finally {
      clearTimeout(timeout)
      this.#loading = false
    }
  }
  #failure() {
    if (this.#abort.signal.aborted || this.#unavailable) return
    this.#unavailable = true
    this.#stage?.dispose()
    this.#stage = null
    this.#pending = false
    this.root.dataset.state = 'UNAVAILABLE'
    this.#canvas.hidden = true
    this.#canvas.tabIndex = -1
    this.#hud.replaceChildren()
    this.#cues.clear()
    this.#pager.replaceChildren()
    this.#notice.replaceChildren(icon(ForkKnife, 17), unavailable())
    this.#options.fallback(unavailable())
    this.#paint()
  }
  #state = (state: Transition['state'], open: boolean) => {
    const before = this.root.dataset.state
    this.root.dataset.state = state
    this.#pending = open
    if (open !== this.#wasOpen) {
      // A puff as the food is lifted. It keeps rising while the vapour fades, then rests.
      this.#wasOpen = open
      this.#steam?.puff()
      this.#steamUntil = open ? performance.now() + STEAM_LEAVES : 0
      clearTimeout(this.#steamTimer)
      if (open) this.#steamTimer = window.setTimeout(() => this.#breathe(), STEAM_LEAVES)
    }
    this.#breathe()
    this.#canvas.tabIndex = 0
    this.#canvas.setAttribute(
      'aria-label',
      `${local(this.#scaled.recipe.title)}. ${open ? reassemble() : explore()}`,
    )
    if (open) this.#everOpened = true
    else this.#landed.clear()
    // Ingredients fly over where the neighbours show, so those wait until the dish is whole.
    this.#neighbours.style.visibility = state === 'REASSEMBLING' ? 'hidden' : ''
    if (state === 'ASSEMBLED' && before !== state && this.#everOpened)
      for (const node of [this.#neighbours, this.#position])
        node.animate([{ opacity: 0 }, { opacity: 1 }], NEIGHBOURS)
    if (state === 'ASSEMBLED' && this.#everOpened) {
      this.#selected = -1
      this.#page = 0
      this.#options.select(-1, false)
      if (this.#stage && this.#grid) this.#stage.update(this.#grid, 0, -1)
    }
    this.#paint(true)
  }
  /** An ingredient has reached its place, so its name may arrive. */
  #land = (index: number) => {
    if (this.#landed.has(index)) return
    this.#landed.add(index)
    if (this.root.dataset.state === 'DECONSTRUCTING') this.#paint(true)
  }
  /** The name of one ingredient: the one already on show, or a new one put in reading order. */
  #cue(index: number, arriving: boolean) {
    const shown = this.#cues.get(index)
    if (shown) {
      pressed(shown, this.#selected === index)
      return shown
    }
    const node = this.#label(index)
    // The page's own entrance would replay on every repaint. Arrivals are timed here instead.
    node.style.animation = 'none'
    let after: HTMLButtonElement | null = null
    for (const [other, next] of this.#cues)
      if (other > index && (!after || other < Number(after.dataset.index))) after = next
    this.#hud.insertBefore(node, after)
    this.#cues.set(index, node)
    if (arriving) arrive(node, reduced.matches)
    return node
  }
  /** `arriving` lets names that are new in this painting come in, instead of just being there. */
  #paint(arriving = false) {
    const grid = this.#grid
    if (!grid) return
    const open = this.expanded
    const state = this.root.dataset.state
    const ready = state === 'DECONSTRUCTED'
    this.#pager.replaceChildren()
    const { rails, slots } = layout(grid, this.#page)
    this.root.classList.toggle('spread', open)
    this.root.classList.toggle('compact', grid.h < 140)
    for (const peek of this.#peeks) peek.hidden = open
    this.#position.hidden = open || state === 'REASSEMBLING'
    if (this.#options.mark) this.#options.mark.hidden = open
    this.#prev.hidden = !open || grid.pages < 2
    this.#next.hidden = !open || grid.pages < 2
    this.#explode.hidden = this.#unavailable
    if (open) {
      // The first rail stays empty so the ingredient grid keeps its balance.
      const buttons = [this.#explode, this.#prev, this.#next]
      buttons.forEach((button, i) => {
        const r = rails[i + 1]
        if (r) place(button, r)
      })
    } else {
      for (const b of [this.#explode, this.#prev, this.#next]) b.removeAttribute('style')
    }
    pin(this.#explode, open ? reassemble() : explore())
    this.#explode.replaceChildren(
      icon(open ? Stack : Cube, 19),
      el('span', '', open ? reassemble() : explore()),
    )
    // Names stay from one painting to the next, so they keep their focus and never flicker.
    for (const node of [...this.#hud.children]) if (!node.matches('button')) node.remove()
    const kept = new Set<number>()
    if (ready || state === 'DECONSTRUCTING') {
      for (const { index, label, model } of slots) {
        if (!ready && !this.#landed.has(index)) continue
        if (label) {
          place(this.#cue(index, arriving), label)
          kept.add(index)
        }
        if (!ready) continue
        if (index === this.#selected) {
          const ring = el('span', 'focus-ring')
          place(ring, model)
          this.#hud.append(ring)
        }
        if (this.#missing.has(index)) {
          const marker = el('span', 'missing', icon(ForkKnife, 18), el('span', '', unavailable()))
          place(marker, model)
          this.#hud.append(marker)
        }
      }
    }
    for (const [index, node] of this.#cues) {
      if (kept.has(index)) continue
      this.#cues.delete(index)
      // They fade ahead of food that is going back. On any other change they are simply replaced.
      if (state === 'REASSEMBLING') leave(node, reduced.matches)
      else node.remove()
    }
    if (!ready) return
    if (grid.pages > 1 && grid.markers) {
      for (let i = 0; i < grid.pages; i++) this.#pager.append(el('i', i === this.#page ? 'current' : ''))
    }
    const first = slots[0]?.index
    // A phone that was turned, or larger letters, move the names or the list. The one that is
    // chosen comes into sight again, but not each time a bar of the browser slides away.
    const listed = grid.moveText ? getComputedStyle(document.documentElement).fontSize : ''
    if (listed && first !== undefined && (this.#selected !== first || listed !== this.#listed)) {
      this.#selected = first
      this.#options.select(first, true)
    }
    this.#listed = listed
  }
  #turn(delta: number) {
    const grid = this.#grid
    if (!this.expanded || !grid || grid.pages < 2) return
    this.#page = (this.#page + delta + grid.pages) % grid.pages
    this.#selected = -1
    this.#options.select(-1, false)
    this.#stage?.update(grid, this.#page, -1)
    this.#paint(true)
    const names = layout(grid, this.#page).slots.map(({ index }) => this.#scaled.lines[index]?.label)
    this.#notice.classList.add('sr')
    this.#notice.textContent = `${this.#page + 1} / ${grid.pages}. ${names.join(', ')}`
    clearTimeout(this.#timer)
    this.#timer = window.setTimeout(() => {
      this.#notice.textContent = ''
      this.#notice.classList.remove('sr')
    }, 1800)
  }
  get expanded() {
    return this.#stage?.timeline.open ?? this.#pending
  }
  get unavailable() {
    return this.#unavailable
  }
  select(index: number, fromViewer = false) {
    const grid = this.#grid
    if (index < 0 || index >= this.#scaled.lines.length) return
    this.#selected = index
    if (grid) {
      this.#page = Math.floor(index / grid.count)
      this.#stage?.update(grid, this.#page, index)
    }
    if (!this.#unavailable) this.toggle(true)
    this.#options.select(index, fromViewer)
    if (this.#missing.has(index)) announce(unavailable())
    this.#paint()
  }
  toggle(open: boolean) {
    if (this.#unavailable) {
      announce(unavailable())
      return
    }
    this.#pending = open
    if (this.#stage) this.#stage.toggle(open)
    else this.#paint()
  }
  update(data: Scaled) {
    this.#scaled = data
    // Amounts have changed, so every name is written again.
    for (const node of this.#cues.values()) node.remove()
    this.#cues.clear()
    this.#arrange()
  }
  dispose() {
    clearTimeout(this.#timer)
    clearTimeout(this.#expires)
    clearTimeout(this.#moving)
    clearTimeout(this.#steamTimer)
    this.#abort.abort()
    this.#steam?.dispose()
    this.#stage?.dispose()
    this.#observer.disconnect()
    this.#visible.disconnect()
  }
}
