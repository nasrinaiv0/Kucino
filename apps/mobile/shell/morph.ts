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
/**
 * Swaps screens. When both show the same dish or chef, its picture travels from
 * one to the other, so the eye never loses it. Browsers without view transitions,
 * and people who prefer less motion, get the new screen at once.
 */
export function morph(key: string | null, swap: () => void) {
  if (!document.startViewTransition || !motion()) {
    swap()
    return
  }
  const from = key ? subject(key) : null
  if (from) from.style.viewTransitionName = SHARED
  let to: HTMLElement | null = null
  const transition = document.startViewTransition(() => {
    if (from) from.style.viewTransitionName = ''
    swap()
    to = from && key ? subject(key) : null
    if (to) to.style.viewTransitionName = SHARED
  })
  // A newer navigation may skip this one. The screen itself has still changed.
  transition.ready.catch(() => {})
  void transition.finished.finally(() => {
    if (to) to.style.viewTransitionName = ''
  })
}
