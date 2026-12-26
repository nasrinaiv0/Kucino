/**
 * The scenes of the welcome, made from scenes.ts. Every picture fills the screen and melts into
 * its own dark colour where the words stand. A scene covers the one before it, and only then is
 * the one before taken away, so a picture that is slow to come never leaves an empty screen.
 */
import { framed } from '../gallery/framed.ts'
import { el, picture } from '../ui.ts'
import { pictureOf } from './pictures.ts'
import { DRIFT, type Reel, SETTLE } from './reel.ts'
import { camera, DOORWAY, type Frame, SCENES, type Scene, WALL } from './scenes.ts'

/** Starts a scene. Tells whether it has covered what was there, once it has. */
export type Shot = { root: HTMLElement; start(): Promise<boolean> }

/** Shown only once it can be drawn whole, so no picture arrives in strips. */
const drawn = (image: HTMLImageElement) =>
  image.decode().then(
    () => true,
    () => false,
  )
type Layer = { root: HTMLElement; lens: HTMLElement; tone: string; frame: Frame; ready: Promise<boolean> }
/** One picture on its own fill, unseen until it is asked for. */
function layer(frame: Frame): Layer | null {
  const found = pictureOf(frame.dish, frame.shot)
  if (!found) return null
  const image = framed({ ...found, focus: frame.part })
  const lens = el('div', 'intro-lens box', image)
  lens.style.transform = camera(frame.from)
  const root = el('div', 'intro-layer', el('div', 'intro-photo', lens))
  root.style.setProperty('--tone', found.tone)
  return { root, lens, tone: found.tone, frame, ready: drawn(image) }
}
/** Longer than any phrase, so the camera is still moving when the next picture comes. */
const TRAVEL = 7500
const over = (run: Animation | null) =>
  run
    ? run.finished.then(
        () => true,
        () => true,
      )
    : Promise.resolve(true)
type Way = {
  melt: number
  /** How the camera moves: slowly throughout, or quickly at first where the picture is brief. */
  ease?: string
  /** The picture opens from one cut to another instead of melting in whole. */
  cut?: readonly [string, string]
}
/** Brings a picture in, when it is due or as soon as it has come, and sets the camera moving. */
async function appear({ root, lens, frame, ready }: Layer, { melt, ease = DRIFT, cut }: Way, reel: Reel) {
  const asked = performance.now()
  if (!(await ready)) return false
  const wait = Math.max(0, (frame.after ?? 0) - (performance.now() - asked))
  reel.play(lens, { transform: [camera(frame.from), camera(frame.to)] }, TRAVEL, { wait, ease })
  const shown = reel.play(root, { opacity: [0, 1] }, melt, { wait, ease: 'ease-in-out' })
  return over((cut && reel.play(root, { clipPath: cut }, OPENING, { wait, ease: DRIFT })) || shown)
}

function views({ frames, melt }: Extract<Scene, { kind: 'views' }>, reel: Reel): Shot {
  const layers = frames.flatMap((frame) => layer(frame) ?? [])
  const way = { melt, ease: layers.length > 1 ? SETTLE : DRIFT }
  return {
    root: el('div', 'intro-shot', ...layers.map(({ root }) => root)),
    // Whichever comes first covers the scene before.
    start: () => Promise.any(layers.map((one) => appear(one, way, reel).then(must))).catch(() => false),
  }
}
/** Lets only a picture that did come count as the first one. */
function must(came: boolean) {
  if (!came) throw new Error('No picture')
  return came
}

/** How long the dish is seen before it opens, and how long it takes to open. */
const WHOLE = 750
const OPENING = 1500
/** The dish stands a little above the middle, where its picture puts it. */
const circle = (size: number) => `circle(${size}% at 50% 42%)`
function opens({ dish, inside }: Extract<Scene, { kind: 'opens' }>, reel: Reel): Shot {
  const above = layer(dish)
  const below = layer({ ...inside, after: WHOLE })
  // Both lie on one fill, so where there is no picture the opening has no edge.
  if (above && below) below.root.style.setProperty('--tone', above.tone)
  return {
    root: el('div', 'intro-shot', ...[above, below].flatMap((one) => one?.root ?? [])),
    async start() {
      const covered = above && appear(above, { melt: 420, ease: SETTLE }, reel)
      const opened = below && appear(below, { melt: 200, ease: SETTLE, cut: [circle(0), circle(118)] }, reel)
      return (await covered) || (await opened) || false
    },
  }
}

const COLUMNS = 3
/** Between one dish of the wall and the next. */
const STAGGER = 45
function wall({ dishes }: Extract<Scene, { kind: 'wall' }>, reel: Reel): Shot {
  const tiles = dishes.flatMap((dish) => {
    const found = pictureOf(dish, WALL)
    return found ? [picture(found.thumb, '', 'intro-tile')] : []
  })
  const columns = Array.from({ length: COLUMNS }, (_, at) =>
    el('div', 'intro-column', ...tiles.filter((_tile, i) => i % COLUMNS === at)),
  )
  const root = el('div', 'intro-shot intro-layer', el('div', 'intro-photo intro-wall', ...columns))
  const ready = tiles.map(drawn)
  return {
    root,
    start() {
      for (const [i, tile] of tiles.entries())
        void ready[i]?.then((ok) => {
          if (!ok) return
          const wait = (Math.floor(i / COLUMNS) + (i % COLUMNS)) * STAGGER
          reel.play(tile, { opacity: [0, 1] }, 420, { wait, ease: 'ease-out' })
          reel.play(tile, { transform: ['translateY(9%) scale(0.92)', 'none'] }, 900, { wait })
        })
      // Neighbours pass each other slowly, like shelves.
      for (const [at, column] of columns.entries()) {
        const [low, high] = ['translateY(3%)', 'translateY(-5%)'] as const
        reel.play(column, { transform: at % 2 ? [high, low] : [low, high] }, TRAVEL, { ease: DRIFT })
      }
      return over(reel.play(root, { opacity: [0, 1] }, 420, { ease: 'ease-in-out' }))
    },
  }
}

function make(scene: Scene, reel: Reel): Shot {
  if (scene.kind === 'views') return views(scene, reel)
  return scene.kind === 'opens' ? opens(scene, reel) : wall(scene, reel)
}
export function shots(reel: Reel) {
  const made = new Map<Scene, Shot>()
  /** Makes a scene, which sets its pictures loading. The same scene is made once. */
  function shot(line: number, phrase: number) {
    const scene = SCENES[line]?.[phrase]
    if (!scene) return null
    const held = made.get(scene) ?? make(scene, reel)
    made.set(scene, held)
    return held
  }
  return {
    shot,
    /** All the pictures of one line. */
    prepare(line: number) {
      for (const phrase of (SCENES[line] ?? []).keys()) shot(line, phrase)
    },
  }
}

/** The picture behind the door. It is still until the press, and then the camera walks into it. */
const WALK = 3400
export function doorway(reel: Reel) {
  const scene = layer(DOORWAY)
  void scene?.ready.then((ok) => {
    if (ok) reel.play(scene.root, { opacity: [0, 1] }, 600, { ease: 'ease-out' })
  })
  return {
    root: scene?.root ?? el('div'),
    enter() {
      const [from, to] = [camera(DOORWAY.from), camera(DOORWAY.to)] as const
      if (scene)
        reel.play(scene.lens, { transform: [from, to] }, WALK, { ease: 'cubic-bezier(0.5, 0, 0.3, 1)' })
    },
  }
}
