/**
 * Glass that bends what is behind it in Safari, where a page cannot be bent as it is drawn
 * (bend.ts). What lies behind a bar or a button here is simple, so it is drawn a second time, small
 * and beforehand (tiles.ts, sketch.ts), and the graphics chip looks at it through the shape of the
 * glass (optics.ts). While the page scrolls, a frame reads how far, and nothing else of the page.
 *
 * It lies over the frosted glass, which stays wherever this one cannot know what is behind it: a
 * dish in 3D, a film, a page that has only just come. At rest nothing runs.
 */
import { curtainUp } from './curtain.ts'
import { quiet } from './engine.ts'
import { keepsUp } from './pace.ts'
import { presence } from './presence.ts'
import { rim } from './rim.ts'
import { shrinker } from './shrink.ts'
import type { Glass } from './squares.ts'
import { tiles } from './tiles.ts'
import { type View, view } from './view.ts'
import { watch } from './watch.ts'

/** A page that has just come has other things to do first. In ms. */
const SETTLE = 120
/** On average a frame may take this long here. Beyond it the frosted glass is the better one. */
const DEAREST = 5
const ENOUGH = 60

const views = new Set<View>()
let store: ReturnType<typeof tiles> | undefined
let page: HTMLElement | null = null
let leave = () => {}
/** For good, in this visit: the phone cannot keep up, or something is not as it should be. */
let off = false
let ticking = 0
let working = 0
let until = 0
/** The edge of the drop over the tabs. */
let edge: ReturnType<typeof rim> | undefined
let shrink: ReturnType<typeof shrinker> | undefined

const pace = { last: 0, gaps: [] as number[], cost: 0, frames: 0 }
function judge(now: number, moving: boolean, cost: number) {
  if (moving && pace.last) pace.gaps.push(now - pace.last)
  pace.last = moving ? now : 0
  pace.cost += cost
  const even = keepsUp(pace.gaps)
  if (even !== null) pace.gaps = []
  if (++pace.frames < ENOUGH) return even !== false
  const dear = pace.cost / pace.frames > DEAREST
  Object.assign(pace, { cost: 0, frames: 0 })
  return even !== false && !dear
}
function careful(work: () => void) {
  if (off) return
  try {
    work()
  } catch {
    retire()
  }
}
function retire() {
  off = true
  leave()
  for (const one of views) one.leave()
  edge?.hide()
}
function wake(time = 0) {
  until = Math.max(until, performance.now() + time)
  if (!off && store) ticking ||= requestAnimationFrame((now) => careful(() => frame(now)))
}
function frame(now: number) {
  ticking = 0
  const from = performance.now()
  store?.look()
  for (const one of views) {
    const { optics } = one
    if (!optics || one.hidden) continue
    const { box } = one
    if (!box.width) continue
    const squares = store?.behind({ optics, box })
    if (squares) one.draw(squares)
    else one.hide()
  }
  const moving = now < until
  if (!judge(now, moving, performance.now() - from)) return retire()
  if (moving) wake()
  working ||= window.setTimeout(() => careful(work))
}
/** One thing at a time, so that a finger never waits for more than that. */
function work() {
  working = 0
  if (!store) return
  const glasses: Glass[] = []
  for (const one of views) {
    const { rest: box, hidden } = one
    // While the page moves, only what is seen counts.
    if (!box.width || (hidden && performance.now() < until)) continue
    if (!one.optics || one.optics.lost) {
      one.lay()
      return wake()
    }
    if (one.optics.ready()) glasses.push({ optics: one.optics, box, hidden })
    else working ||= window.setTimeout(() => careful(work), SETTLE / 4)
  }
  const lifted = edge?.glass
  if (lifted) glasses.push({ ...lifted, hidden: true })
  const shows = store.next(glasses)
  if (shows === null) edge?.make()
  if (shows) wake()
  // While the page moves, the next frame asks for the next square.
  if (shows !== null && performance.now() >= until) working ||= window.setTimeout(() => careful(work))
}

/** Follows the page the glass is on now. */
function follow() {
  const all = [...views].map(({ surface }) => surface.closest<HTMLElement>('.page'))
  const now = all.find((one) => one?.isConnected)
  const next = now?.querySelector<HTMLElement>('.page-scroll') ?? null
  if (next === page) return
  leave()
  page = next
  // What the glass showed belonged to the page that has gone.
  for (const one of views) one.hide()
  if (!next || !now || off || quiet()) return
  const waiting = window.setTimeout(() => careful(() => open(now, next)), SETTLE)
  leave = () => window.clearTimeout(waiting)
}
function open(whole: HTMLElement, scroll: HTMLElement) {
  shrink ??= shrinker((name) => {
    store?.arrived(name)
    working ||= window.setTimeout(() => careful(work))
  })
  const mine = tiles(scroll, shrink)
  store = mine
  for (const one of views) if (one.optics) one.lay()
  const stop = watch(whole, scroll, {
    moves: wake,
    changed(nodes) {
      for (const node of nodes) if (node.isConnected) mine.changed(node)
      wake()
    },
    slid(row) {
      mine.slid(row)
      wake()
    },
    afresh() {
      mine.clear()
      for (const one of views) one.again()
      wake()
    },
  })
  leave = () => {
    stop()
    mine.clear()
    store = undefined
    leave = () => {}
  }
  wake()
}
/** The drop a finger lifts off the open tab. */
export function lift(gloss: HTMLElement) {
  edge = rim(gloss, {
    behind: (one) => store?.behind(one) ?? null,
    look: () => [...views].find(({ surface }) => surface.matches('.tabs'))?.look,
    wanted() {
      working ||= window.setTimeout(() => careful(work))
    },
    careful,
  })
}
const arrivals = new MutationObserver(follow)

export function clear(surface: HTMLElement) {
  const one = view(surface)
  presence(surface, {
    here() {
      if (off) return
      views.add(one)
      void curtainUp().then(() => {
        follow()
        wake()
      })
    },
    resized() {
      one.size()
      wake()
    },
    gone() {
      if (one.optics) store?.gone(one.optics)
      one.leave()
      views.delete(one)
    },
  })
  const app = document.querySelector('#app')
  if (app) arrivals.observe(app, { childList: true })
}
