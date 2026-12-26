import { motion } from '../ui.ts'

const SHARED = 'subject'
const visible = (node: Element) => {
  const box = node.getBoundingClientRect()
  return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth
}
function subject(key: string) {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-subject="${CSS.escape(key)}"]`)
  return [...nodes].find(visible) ?? null
}
/** The change of screen that the browser has been asked for and has not made yet. */
let waiting: (() => void) | undefined
/**
 * Makes that change now. A browser runs it a little later, a slow phone much later, and whatever
 * is shown in the meantime would be covered by a screen the person has already left.
 */
export function settle() {
  const late = waiting
  waiting = undefined
  late?.()
}
/**
 * Swaps screens. When both show the same dish or chef, its picture travels from
 * one to the other, so the eye never loses it. Browsers without view transitions,
 * and people who prefer less motion, get the new screen at once.
 */
export function morph(key: string | null, swap: () => void) {
  settle()
  if (!document.startViewTransition || !motion()) {
    swap()
    return
  }
  const from = key ? subject(key) : null
  if (from) from.style.viewTransitionName = SHARED
  let to: HTMLElement | null = null
  const change = () => {
    if (from) from.style.viewTransitionName = ''
    swap()
    to = from && key ? subject(key) : null
    if (to) to.style.viewTransitionName = SHARED
  }
  waiting = change
  const transition = document.startViewTransition(() => {
    if (waiting === change) settle()
  })
  // A newer navigation may skip this one. The screen itself has still changed.
  transition.ready.catch(() => {})
  void transition.finished.finally(() => {
    if (to) to.style.viewTransitionName = ''
  })
}
