import { Bookmark, Box, ChevronLeft, ChevronRight, Layers2, RotateCcw, Utensils } from 'lucide'
import type { Scaled } from '../../../packages/contracts/cooking.ts'
import type { FileRef, Scene, Tier } from '../../../packages/contracts/scene.ts'
import { announce, button, el, icon, local, modalOpen, picture, pressed, reduced, t } from '../ui.ts'
import type { Transition } from './motion.ts'
import { type Grid, layout, plan, type Rect } from './space.ts'
import type { Stage } from './stage.ts'

type Options = {
  browse: () => void
  save: () => void
  select: (index: number, fromViewer: boolean) => void
  fallback: (reason: string) => void
}
const unavailable = () => t('3D unavailable', 'Walang 3D', '3D non disponibile')
const explore = () => t('Deconstruct', 'Paghiwa-hiwalayin', 'Scomponi')
const reassemble = () => t('Reassemble', 'Buuin muli', 'Ricomponi')
const instructions = () =>
  t(
    'Drag to rotate. Pinch to zoom. Tap to see ingredients. Use the arrow keys, plus, minus or Enter.',
    'I-drag para umikot. Ipagsapit ang mga daliri para paliitin. I-tap para sa sangkap. Gamitin ang mga arrow, plus, minus o Enter.',
    'Trascina per ruotare. Pizzica per ingrandire. Tocca per vedere gli ingredienti. Usa i tasti freccia, più, meno o Invio.',
  )
const place = (node: HTMLElement, box: Rect) => {
  node.style.width = `${box.w}px`
  node.style.height = `${box.h}px`
  node.style.left = `${box.x}px`
  node.style.top = `${box.y}px`
}
function quality(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData: boolean } }
  const forced = new URLSearchParams(location.search).get('quality')
  if (forced === 'lite' || forced === 'full') return forced
  return nav.connection?.saveData || (nav.deviceMemory ?? 6) <= 4 || navigator.hardwareConcurrency <= 4
    ? 'lite'
    : 'full'
}
function pin(b: HTMLButtonElement, label: string) {
  b.setAttribute('aria-label', label)
  b.title = label
}
function thumb(file: FileRef | null, alt: string) {
  const fallback = el('div', 'preview')
  if (file) fallback.append(picture(file.url, alt))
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
  #back: HTMLButtonElement
  #save: HTMLButtonElement
  #reset: HTMLButtonElement
  #explode: HTMLButtonElement
  #prev: HTMLButtonElement
  #next: HTMLButtonElement
  #options: Options
  #scaled: Scaled
  #grid: Grid | null = null
  #page = 0
  #selected = -1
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

  constructor(data: Scaled, preview: FileRef | null, saved: boolean, options: Options) {
    this.#options = options
    this.#scaled = data
    this.#fallback = thumb(preview, local(data.recipe.title))
    const { root } = this
    root.dataset.state = 'LOADING'
    root.setAttribute('aria-label', t('Interactive dish', 'Pagkain sa 3D', 'Piatto interattivo'))
    this.#notice.setAttribute('role', 'status')
    this.#pager.setAttribute('aria-hidden', 'true')
    this.#back = button(
      'glass back',
      t('Recipe collection', 'Koleksiyon ng resipe', 'Raccolta di ricette'),
      options.browse,
      icon(ChevronLeft, 24),
      el('span', '', t('Recipes', 'Mga resipe', 'Ricette')),
    )
    this.#save = button('glass save', '', options.save, icon(Bookmark, 21))
    this.saved(saved)
    this.#reset = button(
      'glass reset',
      t('Reset camera', 'Ibalik ang anggulo', 'Ripristina vista'),
      () => this.#stage?.orbit.reset(),
      icon(RotateCcw, 19),
    )
    this.#explode = button(
      'glass explode',
      explore(),
      () => this.toggle(!this.expanded),
      icon(Box, 22),
      el('span', '', t('Explore ingredients', 'Tuklasin ang mga sangkap', 'Esplora gli ingredienti')),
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
    this.#controls.append(this.#back, this.#save, this.#reset, this.#explode, this.#prev, this.#next)
    root.append(this.#fallback, this.#canvas, this.#hud, this.#pager, this.#controls, this.#notice)
    const description = el('span', 'sr', instructions())
    description.id = 'view-controls'
    this.#canvas.setAttribute('aria-describedby', description.id)
    this.#canvas.setAttribute('role', 'button')
    this.#canvas.setAttribute('aria-label', `${local(data.recipe.title)}. ${explore()}`)
    this.#canvas.tabIndex = -1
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
    reduced.addEventListener('change', () => this.#stage?.redraw(), { signal })
    document.fonts.addEventListener('loadingdone', () => this.#arrange(), { signal })
  }
  #hide = () => this.#stage?.pause(true)
  #visibility = () => {
    const paused = document.hidden || this.#sheet || modalOpen() || !this.#intersect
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
      `${line.label} · ${line.measurement}`,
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
      const [res, { Stage }, { checkBindings }] = await Promise.all([
        fetch(sceneURL, { signal, cache: 'no-store' }),
        import('./stage.ts'),
        import('./load.ts'),
      ])
      if (!res.ok) throw new Error('Unavailable scene')
      const scene: Scene = await res.json()
      checkBindings(scene, recipe)
      if (signal.aborted || this.#unavailable) return
      const view = await Stage.open(
        this.#canvas,
        scene,
        this.#grid,
        {
          select: (index) => this.select(index, true),
          page: (delta) => this.#turn(delta),
          state: this.#state,
          reduced: () => reduced.matches,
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
    this.#pager.replaceChildren()
    this.#notice.replaceChildren(icon(Utensils, 17), unavailable())
    this.#options.fallback(unavailable())
    this.#paint()
  }
  #state = (state: Transition['state'], open: boolean) => {
    this.root.dataset.state = state
    this.#pending = open
    this.#canvas.tabIndex = 0
    this.#canvas.setAttribute(
      'aria-label',
      `${local(this.#scaled.recipe.title)}. ${open ? reassemble() : explore()}`,
    )
    if (open) this.#everOpened = true
    if (state === 'ASSEMBLED' && this.#everOpened) {
      this.#selected = -1
      this.#page = 0
      this.#options.select(-1, false)
      if (this.#stage && this.#grid) this.#stage.update(this.#grid, 0, -1)
    }
    this.#paint()
  }
  #paint() {
    const grid = this.#grid
    if (!grid) return
    const open = this.expanded
    const ready = this.root.dataset.state === 'DECONSTRUCTED'
    const previousFocus = this.#hud.contains(document.activeElement)
    this.#hud.replaceChildren()
    this.#pager.replaceChildren()
    const { rails, slots } = layout(grid, this.#page)
    this.root.classList.toggle('spread', open)
    this.root.classList.toggle('compact', grid.h < 140)
    this.#back.hidden = open
    this.#save.hidden = open
    this.#prev.hidden = !open || grid.pages < 2
    this.#next.hidden = !open || grid.pages < 2
    this.#reset.hidden = !this.#stage
    this.#explode.hidden = this.#unavailable
    if (open) {
      const buttons = [this.#reset, this.#explode, this.#prev, this.#next]
      buttons.forEach((button, i) => {
        const r = rails[i]
        if (r) place(button, r)
      })
    } else {
      for (const b of [this.#reset, this.#explode, this.#prev, this.#next]) b.removeAttribute('style')
    }
    pin(this.#explode, open ? reassemble() : explore())
    this.#explode.replaceChildren(
      icon(open ? Layers2 : Box, 22),
      el(
        'span',
        '',
        open ? reassemble() : t('Explore ingredients', 'Tuklasin ang mga sangkap', 'Esplora gli ingredienti'),
      ),
    )
    if (!ready) return
    for (const { index, label, model } of slots) {
      if (label) {
        const node = this.#label(index)
        place(node, label)
        this.#hud.append(node)
      }
      if (index === this.#selected) {
        const ring = el('span', 'focus-ring')
        place(ring, model)
        this.#hud.append(ring)
      }
      if (this.#missing.has(index)) {
        const marker = el('span', 'missing', icon(Utensils, 18), el('span', '', unavailable()))
        place(marker, model)
        this.#hud.append(marker)
      }
    }
    if (previousFocus)
      this.#hud.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus({ preventScroll: true })
    if (grid.pages > 1 && grid.markers) {
      for (let i = 0; i < grid.pages; i++) this.#pager.append(el('i', i === this.#page ? 'current' : ''))
    }
    const first = slots[0]?.index
    if (grid.moveText && first !== undefined && this.#selected !== first) {
      this.#selected = first
      this.#options.select(first, true)
    }
  }
  #turn(delta: number) {
    const grid = this.#grid
    if (!this.expanded || !grid || grid.pages < 2) return
    this.#page = (this.#page + delta + grid.pages) % grid.pages
    this.#selected = -1
    this.#options.select(-1, false)
    this.#stage?.update(grid, this.#page, -1)
    this.#paint()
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
  saved(value: boolean) {
    pin(
      this.#save,
      value
        ? t('Remove bookmark', 'Alisin sa naka-save', 'Rimuovi dai preferiti')
        : t('Save recipe', 'I-save ang resipe', 'Salva ricetta'),
    )
    pressed(this.#save, value)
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
    this.#arrange()
  }
  dispose() {
    clearTimeout(this.#timer)
    clearTimeout(this.#expires)
    this.#abort.abort()
    this.#stage?.dispose()
    this.#observer.disconnect()
    this.#visible.disconnect()
  }
}
