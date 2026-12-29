/**
 * Tells the styles which shape the window has: `data-bars` and `data-panes` on the root, and
 * `data-fold` with the bend's edges while a folding phone stands half open (styles/room.css).
 * The iPhone app says it with an event, the Android app over its channel (phone.ts); a browser
 * that knows of bends says it itself.
 */
import { type Bars, barsAt, type Fold, isBars, lies, type Maker, panesAt, readFold } from './shape.ts'

let told: Bars | null = null
let bend: Fold | null = null
/** How far down the side the camera and the clock reach, where the tabs stand below them. */
let clear = 0
let heard: (() => void)[] = []
const root = document.documentElement

function maker(): Maker {
  const { userAgent, maxTouchPoints } = navigator
  if (/iPhone|iPod/.test(userAgent)) return 'iphone'
  // An iPad calls itself a Mac. No Mac has a screen to touch.
  return /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 0) ? 'ipad' : 'other'
}
type Segment = { left: number; top: number; right: number; bottom: number }
const isSegment = (one: unknown): one is Segment =>
  typeof one === 'object' &&
  one !== null &&
  ['left', 'top', 'right', 'bottom'].every((side) => typeof Reflect.get(one, side) === 'number')
/** The room between the two halves, from a browser that has them (Chromium 138 and later). */
function between(): Fold | null {
  const view: unknown = Reflect.get(window, 'viewport')
  const all: unknown = typeof view === 'object' && view !== null ? Reflect.get(view, 'segments') : null
  if (!Array.isArray(all) || all.length !== 2) return null
  const [one, other]: unknown[] = all
  if (!isSegment(one) || !isSegment(other)) return null
  return other.left >= one.right
    ? { x: one.right, y: 0, width: other.left - one.right, height: innerHeight }
    : { x: 0, y: one.bottom, width: innerWidth, height: other.top - one.bottom }
}
export const panes = () => (root.dataset.panes === '2' ? 2 : 1)
/** Called when the tabs or the panes have moved, until what comes back is called. */
export function onRoom(tell: () => void) {
  heard = [...heard, tell]
  return () => {
    heard = heard.filter((one) => one !== tell)
  }
}
function measure() {
  const { innerWidth: width, innerHeight: height } = window
  const fold = bend ?? between()
  const before = `${root.dataset.bars}${root.dataset.panes}${root.dataset.fold}`
  root.dataset.bars = barsAt({ width, height, maker: maker(), told })
  root.dataset.panes = `${panesAt(width, height, fold)}`
  if (fold) root.dataset.fold = lies(fold)
  else delete root.dataset.fold
  const book = !!fold && lies(fold) === 'book'
  const [from, to] = fold ? (book ? [fold.x, fold.x + fold.width] : [fold.y, fold.y + fold.height]) : [0, 0]
  root.style.setProperty('--bend-from', `${from}px`)
  root.style.setProperty('--bend-to', `${to}px`)
  root.style.setProperty('--clear', `${clear}px`)
  if (before !== `${root.dataset.bars}${root.dataset.panes}${root.dataset.fold}`)
    for (const tell of heard) tell()
}
/** `room:<bars or ->:<how far down the side is taken>:<fold or ->`, from the app around the page. */
export function hearRoom(message: string) {
  const [word, bars = '-', down = '0', fold = '-'] = message.split(':')
  if (word !== 'room') return
  told = isBars(bars) ? bars : null
  clear = Math.min(Math.max(Number.parseFloat(down) || 0, 0), 400)
  bend = readFold(fold)
  measure()
}
export function followRoom() {
  window.addEventListener('resize', measure)
  document.addEventListener('kucino-room', (event) => {
    if (event instanceof CustomEvent && typeof event.detail === 'string') hearRoom(event.detail)
  })
  measure()
}
