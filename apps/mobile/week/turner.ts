import { el, motion } from '../ui.ts'

type Options = {
  start: number
  /** Where the row stands between two days, many times while it moves. */
  moving: (progress: number) => void
  /** Another day is in front now. */
  turned: (index: number) => void
}
/** Days side by side in a row that a finger turns, one day at a time. */
export function turner({ start, moving, turned }: Options) {
  const root = el('div', 'days')
  let at = start
  let frame = 0
  /** The width the row was last set for. */
  let width = 0
  const place = (smooth: boolean) => {
    const way = getComputedStyle(root).direction === 'rtl' ? -1 : 1
    root.scrollTo({
      left: at * root.clientWidth * way,
      behavior: smooth && motion() ? 'smooth' : 'instant',
    })
  }
  const settle = () => {
    width = root.clientWidth
    place(false)
    moving(at)
  }
  root.addEventListener(
    'scroll',
    () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        // A turned phone moves the row without anybody having chosen another day.
        if (!root.clientWidth || root.clientWidth !== width) return
        const progress = Math.abs(root.scrollLeft) / width
        moving(progress)
        const next = Math.round(progress)
        if (next === at) return
        at = next
        turned(at)
      })
    },
    { passive: true },
  )
  const resized = new ResizeObserver(() => {
    if (root.clientWidth !== width) settle()
  })
  resized.observe(root)
  return {
    root,
    settle,
    /** Turns to a day. The strip follows the row all the way there. */
    show(index: number) {
      if (index === Math.round(Math.abs(root.scrollLeft) / (root.clientWidth || 1))) return
      const before = at
      at = index
      place(true)
      at = before
    },
    /** Puts a day in front without turning, as when the week itself has moved on. */
    jump(index: number) {
      at = index
      settle()
    },
    dispose() {
      cancelAnimationFrame(frame)
      resized.disconnect()
    },
  }
}
