import { animate } from 'motion/mini'
import { motion } from '../ui.ts'

/** The edges of the screen are the phone's own way back. */
const EDGE = 24
/** How far a finger goes before it is clear that it means to go sideways. */
const MEANT = 10
/** This far, or this fast in pixels a millisecond, and the next one comes. */
const FAR = 64
const FAST = 0.45
/** Where there is nothing more on that side, the page gives way only a little. */
const STIFF = 0.22

type Told = {
  /** Whether there is one before (-1) or after (1). */
  can: (step: -1 | 1) => boolean
  go: (step: -1 | 1) => void
}
/**
 * Lets a finger move `node` aside for the one before or after it. Going up and down stays the
 * browser's (`touch-action: pan-y` in styles/pages.css). A mouse has the pictures and the keys.
 */
export function swiped(node: HTMLElement, { can, go }: Told) {
  let held: { id: number; x: number; y: number; time: number; going: boolean } | null = null
  let away = 0
  /** A finger that has moved the page has not pressed the dish it lies on. */
  let spent = false
  const step = () => ((document.documentElement.dir === 'rtl' ? away > 0 : away < 0) ? 1 : -1)
  const back = () => {
    const from = node.style.transform
    node.style.transform = ''
    if (from && motion())
      animate(node, { transform: [from, 'translateX(0px)'] }, { duration: 0.42, ease: [0.16, 1, 0.3, 1] })
  }
  node.addEventListener(
    'pointerdown',
    ({ pointerId, pointerType, isPrimary, clientX, clientY, timeStamp }) => {
      spent = false
      if (pointerType === 'mouse' || !isPrimary || clientX < EDGE || clientX > innerWidth - EDGE) return
      held = { id: pointerId, x: clientX, y: clientY, time: timeStamp, going: false }
      away = 0
    },
  )
  node.addEventListener('pointermove', ({ pointerId, clientX, clientY }) => {
    if (held?.id !== pointerId) return
    away = clientX - held.x
    if (!held.going) {
      if (Math.abs(away) < MEANT) return
      if (Math.abs(away) < Math.abs(clientY - held.y) * 1.3) {
        held = null
        return
      }
      held.going = true
      for (const move of node.getAnimations()) move.cancel()
      node.setPointerCapture(pointerId)
    }
    if (motion()) node.style.transform = `translateX(${can(step()) ? away : away * STIFF}px)`
  })
  node.addEventListener('pointerup', ({ pointerId, timeStamp }) => {
    if (held?.id !== pointerId) return
    const { going, time } = held
    held = null
    if (!going) return
    spent = true
    const far = Math.abs(away)
    if (!can(step()) || (far < FAR && far / Math.max(1, timeStamp - time) < FAST)) {
      back()
      return
    }
    node.style.transform = ''
    go(step())
  })
  node.addEventListener('pointercancel', () => {
    held = null
    back()
  })
  node.addEventListener(
    'click',
    (event) => {
      // The Enter key also sends a click, one without a number of presses.
      if (!spent || !event.detail) return
      spent = false
      event.preventDefault()
      event.stopPropagation()
    },
    { capture: true },
  )
}
