/** How far down the page the eye rests, as a share of its height. */
const EYE = 0.3
/** Nearer to the top than this, the page simply stays at its top. */
const TOP = 24
/** So long after the last step of a scroll, in milliseconds, the page rests. */
const REST = 120

/** In the space between two parts of a page the part that is nearest is the one being read. */
function nearest(node: Element, y: number) {
  const parts = [...node.children].map((part) => {
    const { top, bottom, height } = part.getBoundingClientRect()
    return { part, away: height ? Math.max(top - y, y - bottom, 0) : Number.POSITIVE_INFINITY }
  })
  return parts.reduce((best, next) => (next.away < best.away ? next : best), {
    part: node,
    away: Number.POSITIVE_INFINITY,
  }).part
}

/**
 * Keeps what is being read in sight when the window changes shape: a phone that is turned or
 * unfolded, or a tablet that shares its screen. The lines are then of another length, and the
 * same number of pixels from the top would be another part of the page.
 */
export function keepPlace(scroll: HTMLElement) {
  let held: { node: Element; share: number } | null = null
  let width = scroll.clientWidth
  let waiting = 0
  const hold = () => {
    waiting = 0
    if (scroll.scrollTop < TOP) {
      held = null
      return
    }
    const box = scroll.getBoundingClientRect()
    // A sheet may lie over the page. Then the last place still counts.
    const eye = box.top + box.height * EYE
    const hit = document.elementFromPoint(box.left + box.width / 2, eye)
    if (!hit || !scroll.contains(hit)) return
    const node = hit.clientHeight > box.height ? nearest(hit, eye) : hit
    const { top, height } = node.getBoundingClientRect()
    held = { node, share: height ? (eye - top) / height : 0 }
  }
  scroll.addEventListener(
    'scroll',
    () => {
      // Looked up once the page rests. In every frame of a scroll it was the largest work of all.
      clearTimeout(waiting)
      waiting = window.setTimeout(hold, REST)
    },
    { passive: true },
  )
  new ResizeObserver(() => {
    if (scroll.clientWidth === width) return
    width = scroll.clientWidth
    if (!held?.node.isConnected) return
    const box = scroll.getBoundingClientRect()
    const { top, height } = held.node.getBoundingClientRect()
    scroll.scrollTop += top + held.share * height - (box.top + box.height * EYE)
  }).observe(scroll)
}
