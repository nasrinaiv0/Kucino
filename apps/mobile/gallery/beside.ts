import { onRoom, panes } from '../shell/room.ts'

/**
 * With two panes the pictures of a dish stand under the dish and stay in view with it. With one
 * they scroll with the words, where they were written. They move whenever the window changes its
 * shape, until what comes back is called.
 */
export function beside(photos: HTMLElement | null, dish: Element | null | undefined) {
  if (!photos || !dish) return () => {}
  const home = document.createComment('')
  photos.before(home)
  const seat = () => {
    const [before, now] = [photos.previousSibling, panes() === 2 ? dish : home]
    if (before !== now) now.after(photos)
  }
  seat()
  return onRoom(seat)
}
