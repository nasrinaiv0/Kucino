/**
 * The settings where the window has room for two panes: the list stays on the first side, and
 * what is opened from it stands beside it. Two pages made as ever, put into one.
 */
import type { Page } from '../shell/page.ts'
import { el } from '../ui.ts'

/** How far the list was scrolled: it stays where it was while the other side changes. */
let kept = 0

/** The parts of a page in a pane of its own. Only one of the two may be the page's `main`. */
const pane = ({ root }: Page, cls: string) => el('div', `${root.className} ${cls}`, ...root.childNodes)

export function deskPage(list: Page, detail: Page, address: string): Page & { mark(address: string): void } {
  const first = pane(list, 'desk-list')
  const second = pane(detail, 'desk-detail')
  const scroll = first.querySelector('.page-scroll')
  /** The row whose page is open. */
  function mark(at: string) {
    for (const row of first.querySelectorAll('a.set-row'))
      if (row.getAttribute('href') === at) row.setAttribute('aria-current', 'page')
      else row.removeAttribute('aria-current')
  }
  mark(address)
  return {
    root: el('main', 'page desk', first, second),
    title: detail.title,
    mark,
    /** The list is in the same place on every page of the settings, whichever was open before. */
    rests: () => scroll?.scrollTo(0, kept),
    attached() {
      list.attached?.()
      detail.attached?.()
    },
    refresh() {
      list.refresh?.()
      detail.refresh?.()
    },
    dispose() {
      kept = scroll?.scrollTop ?? 0
      list.dispose?.()
      detail.dispose?.()
    },
  }
}
