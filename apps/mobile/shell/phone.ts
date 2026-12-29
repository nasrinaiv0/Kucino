import { motion } from '../ui.ts'
import { followRoom, hearRoom } from './room.ts'

/**
 * What the page asks of the app around it. In a browser there is no app, and every call here
 * does nothing. iOS gives each part a handler of its own. Android hands over one private
 * channel once the page has loaded (apps/native/android/Shell.java).
 */
export type Handler = { postMessage(order: unknown): unknown }
const HELLO = 'kucino-shell'
const EDGES = /^edges:((?:\d{1,4}\.\d\d,){3}\d{1,4}\.\d\d)$/
const SIDES = ['--left', '--top', '--right', '--bottom'] as const
let channel: MessagePort | null = null
let last = ''

const canPost = (value: unknown): value is Handler =>
  typeof value === 'object' &&
  value !== null &&
  'postMessage' in value &&
  typeof value.postMessage === 'function'
/** One of the iPhone app's handlers that answers, or nothing. `native.ts` only sends. */
export function bridge(name: string): Handler | null {
  const all: unknown = window.webkit?.messageHandlers
  if (typeof all !== 'object' || all === null) return null
  const found: unknown = Reflect.get(all, name)
  return canPost(found) ? found : null
}
/** Speaks to the app if there is one. The page never waits for it and never needs it. */
export function say(order: string) {
  try {
    ;(bridge('shell') ?? channel)?.postMessage(order)
  } catch {
    /* The page works the same without it. */
  }
}
/** Tells the app the theme and accent, for its status bar, text cursor and selection. */
function look() {
  const root = document.documentElement
  const colour = getComputedStyle(root).getPropertyValue('--sub').trim()
  // The build may shorten #ffffff to #fff.
  const accent = colour.length === 4 ? colour.replace(/[0-9a-f]/gi, '$&$&') : colour
  const order = `look:${root.dataset.theme ?? 'system'}:${accent}`
  if (order === last) return
  last = order
  say(order)
}
/** Android says how large its bars are, because older web views do not tell the page. */
function edges(message: unknown) {
  const sizes = typeof message === 'string' ? EDGES.exec(message)?.[1]?.split(',') : undefined
  if (!sizes) return
  for (const [index, side] of SIDES.entries())
    document.documentElement.style.setProperty(side, `${sizes[index]}px`)
}
function open(port: MessagePort) {
  channel?.close()
  channel = port
  port.onmessage = ({ data }) => {
    edges(data)
    if (typeof data === 'string') hearRoom(data)
  }
  // The name and shape that the voice control expects (apps/mobile/voice/driver.ts).
  Object.defineProperty(window, 'KucinoVoice', {
    configurable: true,
    value: { post: (order: string) => say(order) },
  })
  // Only the Android app opens this channel. Its guidance asks for larger touch areas.
  document.documentElement.dataset.phone = 'android'
  last = ''
  look()
  say('edges')
  say('room')
}
/** iOS passes on a tap on the status bar, which cannot reach what scrolls inside the page. */
function toTop() {
  const seen = document.querySelector('dialog[open]') ?? document
  for (const box of seen.querySelectorAll('.page-scroll, .scroll, .sheet-body'))
    box.scrollTo({ top: 0, behavior: motion() ? 'smooth' : 'instant' })
}
export function followPhone() {
  window.addEventListener('message', ({ data, source, origin, ports }) => {
    // Only the app sends without a window or an origin. A frame such as the video player has both.
    const [port] = ports
    if (data === HELLO && source === null && origin === '' && port) open(port)
  })
  document.addEventListener('scroll-top', toTop)
  new MutationObserver(look).observe(document.documentElement, {
    attributeFilter: ['data-theme', 'data-appearance', 'data-palette', 'data-accent'],
  })
  // Dark mode can come by itself in the evening, without a change on the page.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    last = ''
    look()
  })
  look()
  followRoom()
  // The iPhone app answers with an event of its own; Android is asked once its channel is open.
  say('room')
}
