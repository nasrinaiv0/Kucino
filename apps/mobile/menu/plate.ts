import { el, modalOpen, reduced, steamWanted, t } from '../ui.ts'
import { modelBytes } from '../viewer/bytes.ts'
import { type Grid, plan } from '../viewer/space.ts'
import type { Stage, Staged } from '../viewer/stage.ts'
import { Steam } from '../viewer/steam.ts'
import { posed } from '../viewer/still.ts'
import { quality } from '../viewer/tier.ts'
import type { Plated } from './dishes.ts'

const CAMERA = { elevation: 40, minZoom: 0.8, maxZoom: 1.55 } as const
/** A phone that has shown nothing after this long keeps the still. */
const PATIENCE = 24_000
const nothing = () => {}

function staged(plate: Plated): Staged {
  const tier = quality()
  return {
    quality: tier,
    finished: { ...plate[tier], nodes: plate.nodes },
    vessel: plate.nodes.filter((node) => node.startsWith('vessel')),
    ingredients: [],
    camera: { ...CAMERA, yaw: plate.yaw },
  }
}

/** A dish to come, whole and in 3D. A drag turns it. The page around it still scrolls. */
export class Plate {
  readonly root = el('section', 'viewer plate')
  readonly #canvas = el('canvas', 'turntable')
  readonly #plate: Plated
  readonly #left = new AbortController()
  readonly #size: ResizeObserver
  readonly #sight: IntersectionObserver
  #steam: Steam | null = null
  #stage: Stage | null = null
  #started = false
  #inSight = true
  #covered = false

  constructor(name: string, plate: Plated) {
    this.#plate = plate
    const { root } = this
    const canvas = this.#canvas
    root.dataset.state = 'LOADING'
    root.setAttribute('aria-label', name)
    canvas.setAttribute('role', 'img')
    canvas.setAttribute(
      'aria-label',
      `${name}. ${t('Drag to turn, pinch to zoom.', 'I-drag para umikot, kurutin para i-zoom.', 'Trascina per girarlo, pizzica per ingrandire.')}`,
    )
    root.append(el('div', 'preview', posed(plate.still, plate.shape)), canvas)
    this.#vapour()
    this.#size = new ResizeObserver(() => this.#fit())
    this.#size.observe(root)
    this.#sight = new IntersectionObserver((entries) => {
      this.#inSight = !!entries.at(-1)?.isIntersecting
      this.#look()
    })
    this.#sight.observe(root)
    const { signal } = this.#left
    const cover = (covered: boolean) => () => {
      this.#covered = covered
      this.#look()
    }
    document.addEventListener('sheet-open', cover(true), { signal })
    document.addEventListener('sheet-closed', cover(false), { signal })
    document.addEventListener('visibilitychange', this.#look, { signal })
    document.addEventListener('steam-changed', () => this.#vapour(), { signal })
    window.addEventListener('pagehide', () => this.#stage?.pause(true, true), { signal })
    window.addEventListener('pageshow', this.#look, { signal })
    reduced.addEventListener('change', this.#look, { signal })
    root.addEventListener('pointermove', (e) => e.buttons && this.#steam?.blow(e.movementX), {
      signal,
      passive: true,
    })
  }
  get #grid(): Grid {
    return plan(this.root.clientWidth, this.root.clientHeight, 0, () => 0)
  }
  #vapour() {
    this.#steam?.dispose()
    this.#steam = null
    const { air } = this.#plate
    if (!air || !steamWanted()) return
    this.#steam = new Steam(air, quality())
    this.root.append(this.#steam.root)
    this.#fit()
  }
  #fit() {
    const { clientWidth: width, clientHeight: height } = this.root
    if (!width || !height || this.#left.signal.aborted) return
    this.root.dataset.shape = width / height >= 4 ? 'wide' : width / height >= 2.1 ? 'mid' : 'phone'
    this.#steam?.resize(width, height)
    this.#stage?.update(this.#grid, 0, -1)
    this.#look()
  }
  #look = () => {
    const away = document.hidden || this.#covered || modalOpen() || !this.#inSight
    if (away) this.#steam?.stop()
    else this.#steam?.run(!reduced.matches)
    this.#stage?.pause(away)
    if (!away && this.root.clientWidth) void this.#start()
  }
  async #start() {
    if (this.#started) return
    this.#started = true
    const { signal } = this.#left
    const late = window.setTimeout(() => this.#rest(), PATIENCE)
    try {
      if (!window.WebGL2RenderingContext || !crypto.subtle) throw new Error('Unsupported browser')
      const scene = staged(this.#plate)
      const bytes = modelBytes(scene.finished, signal)
      // Whoever waits for it hears of a failure. Until then nobody does, and that is no error.
      bytes.catch(nothing)
      const { Stage } = await import('../viewer/stage.ts')
      const stage = await Stage.open(
        this.#canvas,
        scene,
        bytes,
        this.#grid,
        {
          ...{ select: nothing, page: nothing, landed: nothing, missing: nothing },
          ...{ slide: nothing, release: nothing },
          state: (state) => {
            this.root.dataset.state = state
            this.#canvas.tabIndex = 0
          },
          reduced: () => reduced.matches,
          error: () => this.#rest(),
        },
        signal,
      )
      if (signal.aborted || this.#canvas.hidden) stage.dispose()
      else this.#stage = stage
      this.#look()
    } catch {
      if (!signal.aborted) this.#rest()
    } finally {
      clearTimeout(late)
    }
  }
  /** Without 3D the still stays, and nothing else changes. */
  #rest() {
    this.#stage?.dispose()
    this.#stage = null
    this.root.dataset.state = 'UNAVAILABLE'
    this.#canvas.hidden = true
  }
  dispose() {
    this.#left.abort()
    this.#size.disconnect()
    this.#sight.disconnect()
    this.#steam?.dispose()
    this.#stage?.dispose()
  }
}
