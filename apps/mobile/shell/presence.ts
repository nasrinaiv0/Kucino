type Told = {
  /** The surface is on the page and has this size. */
  here(size: string): void
  resized(size: string): void
  gone(): void
}
/** Follows a surface that comes onto the page, changes size there, leaves it, and may come back. */
export function presence(surface: HTMLElement, { here, resized, gone }: Told) {
  let on = false
  new ResizeObserver(([entry]) => {
    const size = `${surface.offsetWidth}x${surface.offsetHeight}`
    if (!entry?.contentRect.width) {
      on = false
      gone()
    } else if (on) resized(size)
    else {
      on = true
      here(size)
    }
  }).observe(surface)
}
/** The corners the page gave a surface: a number, or round ends. */
export function corners(surface: HTMLElement) {
  const radius = Number.parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 0
  return radius * 2 >= Math.min(surface.offsetWidth, surface.offsetHeight) - 1 ? 'capsule' : radius
}
