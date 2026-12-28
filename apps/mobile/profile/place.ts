/**
 * A place on "Me" that stays where it is. What stands in it is drawn again only when what it
 * shows has changed, so an answer for one part takes nothing from a finger or a key in another.
 */
import { el } from '../ui.ts'

export function place(shows: () => unknown, draw: () => HTMLElement, after?: (now: HTMLElement) => void) {
  let last = ''
  let root: HTMLElement = el('div')
  return {
    get root() {
      return root
    },
    refresh() {
      const now = JSON.stringify(shows())
      if (now === last) return
      last = now
      const held = root.contains(document.activeElement)
      const next = draw()
      root.replaceWith(next)
      root = next
      after?.(next)
      // The row that was pressed is gone. Its heading says where the keyboard still is.
      if (held) next.querySelector('h2')?.focus()
    },
  }
}
