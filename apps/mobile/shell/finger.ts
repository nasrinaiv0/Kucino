/**
 * One finger, pen or mouse on a bar of glass, from touching down to letting go. What it lies on
 * is not pressed by the browser as well: the bar answers for all of its parts.
 */
import type { GlassScene, Point } from '@moerat/liquid-glass'

export type Finger = {
  /** Whether the bar takes this touch. If not, it stays the browser's. */
  down(point: Point): boolean
  move(point: Point): void
  /** Let go on purpose, or taken away by the system. */
  up(kept: boolean): void
}

export function finger(bar: HTMLElement, scene: GlassScene | undefined, told: Finger) {
  const done = new AbortController()
  const options = { signal: done.signal }
  let held: number | null = null
  /** The browser still sends the click that belongs to a touch that has been dealt with. */
  let spent = false
  const at = ({ clientX, clientY }: PointerEvent): Point => {
    const { left, top } = bar.getBoundingClientRect()
    return { x: clientX - left, y: clientY - top }
  }
  // Safari on iPhone reports touches at half the speed of the screen. The kit has a way round it.
  const pad = scene?.createDragPad(bar, {
    down: told.down,
    move: told.move,
    up: told.up,
  })
  const end = (kept: boolean) => (event: PointerEvent) => {
    if (event.pointerId !== held) return
    held = null
    spent = kept
    told.up(kept)
  }
  bar.addEventListener(
    'pointerdown',
    (event) => {
      // A link can still be opened in a new tab.
      const other = event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey
      if (other || held !== null || (pad && event.pointerType === 'touch')) return
      spent = false
      if (!told.down(at(event))) return
      held = event.pointerId
      bar.setPointerCapture(held)
    },
    options,
  )
  bar.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId === held) told.move(at(event))
    },
    options,
  )
  bar.addEventListener('pointerup', end(true), options)
  bar.addEventListener('pointercancel', end(false), options)
  bar.addEventListener(
    'click',
    (event) => {
      if (!spent || !event.isTrusted) return
      spent = false
      event.preventDefault()
      event.stopPropagation()
    },
    { ...options, capture: true },
  )
  // A long press or a pull on a link would open the browser's menu, or carry the link away.
  for (const name of ['contextmenu', 'dragstart'] as const)
    bar.addEventListener(
      name,
      (event) => {
        if (held !== null) event.preventDefault()
      },
      options,
    )
  return () => {
    done.abort()
    pad?.destroy()
  }
}
