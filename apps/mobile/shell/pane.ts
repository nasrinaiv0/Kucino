/**
 * Glass that bends what is behind it in Safari, where a page cannot be bent as it is drawn
 * (bend.ts). What lies behind a bar or a button here is simple, so it is drawn a second time, small
 * and beforehand (tiles.ts, sketch.ts), and the graphics chip looks at it through the shape of the
 * glass (optics.ts). While the page scrolls, a frame reads how far, and nothing else of the page.
 *
 * It lies over the frosted glass, which stays wherever this one cannot know what is behind it: a
 * dish in 3D, a film, a page that has only just come. At rest nothing runs.
 */

import type { Box } from './behind.ts'
import { curtainUp } from './curtain.ts'
import { quiet } from './engine.ts'
import { noteSlow } from './pace.ts'
import { presence } from './presence.ts'
import { rim } from './rim.ts'
import { shrinker } from './shrink.ts'
import type { Glass } from './squares.ts'
import { type Step, savesPower, strain } from './strain.ts'
import { tiles } from './tiles.ts'
import { type View, view } from './view.ts'
import { watch } from './watch.ts'

/** A page that has just come has other things to do first. In ms. */
const SETTLE = 120
/** While the page moves faster than the first, in px for each ms, a picture of what is in the glass
    lasts for the second, in ms. What is in the glass is soft and flies by, so more of them would not
    be seen. Near rest and under a slow finger every frame has its own. */
const HALF = 28
const SCROLLS = 40
const LASTS = [
  [1.8, 62],
  [1, 45],
  [0.15, HALF],
] as const
/** The page has come to rest once nothing has moved for this long, and only then is more of it read
    and drawn. What is missing under the glass on the way comes at this rate. */
const RESTS = 110
const HURRY = 90
/** And what is only for later comes once nobody has touched the page for this long. */
const QUIET = 700
/** A phone that saves power is asked again after a while, so many times. */
const [LATER, TIMES] = [2500, 4]

const views = new Set<View>()
let store: ReturnType<typeof tiles> | undefined
let page: HTMLElement | null = null
let leave = () => {}
/** For good, in this visit: the phone cannot keep up, or something is not as it should be. */
let off = false
let ticking = 0
let working = 0
let resting = 0
let until = 0
/** The edge of the drop over the tabs. */
let edge: ReturnType<typeof rim> | undefined
let shrink: ReturnType<typeof shrinker> | undefined

const judge = strain()
let step: Step = 0
/** Every frame is looked at while the phone is judged, once for each page. Asking the browser for a
    frame costs more than skipping a picture saves, so otherwise it is only asked for the next picture. */
let judging = false
let ending = 0
/** Until then the glass itself may move. Else only the page does, and where the glass is is known. */
let shifting = 0
let touched = false
/** Something under a piece of glass is not drawn yet. */
let missing = false
const last = { drawn: 0, lasts: 0, worked: 0 }
type Place = { box: Box; hidden: boolean }
const places = new Map<View, Place>()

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
function wake(time = 0, itself = false) {
  const now = performance.now()
  if (time) until = Math.max(until, now + time)
  if (itself) shifting = Math.max(shifting, now + time)
  if (!time || itself || judging || now - last.drawn >= last.lasts) tick()
  else end()
}
/** Comes back once the page has stopped, for the last picture. */
function end() {
  ending ||= window.setTimeout(() => {
    ending = 0
    if (performance.now() < until) end()
    else tick()
  }, SCROLLS)
}
function tick() {
  if (!off && store) ticking ||= requestAnimationFrame((now) => careful(() => frame(now)))
}
/** What is only for later waits until nobody has touched the page for a while. */
function later() {
  resting = 0
  if (off || !store || edge?.glass) return
  if (touched || performance.now() < until + QUIET) {
    resting = window.setTimeout(later, QUIET)
    return
  }
  // Making it takes the longest of all.
  careful(() => edge?.make())
  plan()
}
/** Asks for the next piece of work, once the page is at rest. */
function plan(wait = 0) {
  if (!wait) window.clearTimeout(working)
  if (!wait || !working) working = window.setTimeout(() => careful(work), wait)
}
function frame(now: number) {
  ticking = 0
  if (!store) return
  const from = performance.now()
  const moving = now < until
  if (!moving || now - last.drawn >= last.lasts) {
    const speed = store.look() / Math.max(1, now - last.drawn)
    const lasts = LASTS.find(([fast]) => speed > fast)?.[1] ?? 0
    last.lasts = step ? Math.max(HALF, lasts) : lasts
    last.drawn = now
    if (now <= shifting || !moving) places.clear()
    missing = false
    for (const one of views) show(one)
  }
  const told = judging ? judge(now, moving, performance.now() - from) : null
  if (told !== null) {
    judging = told !== step
    step = told
  }
  // The phone cannot keep up, not even at half the rate.
  if (step === 2) {
    noteSlow()
    return retire()
  }
  if (moving && (judging || now < shifting)) tick()
  else if (moving) end()
  if (!moving) plan(Math.max(0, until + RESTS - now))
  else if (missing && !touched && now - last.worked > HURRY) plan()
}
function show(one: View) {
  const { optics } = one
  if (!optics) return
  let place = places.get(one)
  if (!place) {
    place = { box: one.box, hidden: one.hidden }
    places.set(one, place)
  }
  if (place.hidden || !place.box.width) return
  const squares = store?.behind({ optics, box: place.box })
  if (squares) one.draw(squares)
  else {
    missing = true
    one.hide()
  }
}
/** One thing at a time, and none while a finger moves the page. */
function work() {
  working = 0
  if (!store) return
  const now = performance.now()
  const moving = now < until
  const lifted = edge?.glass
  if ((touched && !lifted) || (moving && !missing)) return
  last.worked = now
  const glasses: Glass[] = []
  for (const one of views) {
    const { rest: box } = one
    if (!box.width) continue
    if (!one.optics || one.optics.lost) {
      one.lay()
      return wake()
    }
    if (one.optics.ready()) glasses.push({ optics: one.optics, box })
    else plan(SETTLE / 4)
  }
  if (lifted) glasses.push({ ...lifted, hidden: true })
  const rested = now > until + QUIET
  const shows = store.next(glasses, rested)
  if (shows === null) {
    if (rested) edge?.make()
    else resting ||= window.setTimeout(later, QUIET)
  }
  if (shows) wake()
  if (shows !== null && !moving) plan()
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
  let waiting = 0
  const start = (times: number) => {
    void savesPower().then((saves) => {
      if (page !== next || off) return
      if (!saves) careful(() => open(now, next))
      else if (times) waiting = window.setTimeout(start, LATER, times - 1)
    })
  }
  waiting = window.setTimeout(start, SETTLE, TIMES)
  leave = () => window.clearTimeout(waiting)
}
function open(whole: HTMLElement, scroll: HTMLElement) {
  shrink ??= shrinker((name) => {
    store?.arrived(name)
    plan()
  })
  touched = false
  judging = true
  const mine = tiles(scroll, shrink)
  store = mine
  for (const one of views) if (one.optics) one.lay()
  const stop = watch(whole, scroll, {
    moves: wake,
    touched(down) {
      touched = down
      if (!down) plan(RESTS)
    },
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
    wanted: () => plan(),
    careful,
  })
  resting ||= window.setTimeout(later, QUIET)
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
      places.delete(one)
    },
  })
  const app = document.querySelector('#app')
  if (app) arrivals.observe(app, { childList: true })
}
