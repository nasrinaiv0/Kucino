import { el } from '../ui.ts'

/** How far a thumb travels before the bar believes it: longer to put it away than to call it back. */
const AWAY = 28
const BACK = 12
/** How much of the head the large name may slide under before the small one takes over. */
const PASSED = 16
/** Near the top the page looks as it first did. */
const TOP = 32

/**
 * What floats over the head of a page: its buttons, which never scroll away, and its name,
 * which arrives once the large one has left. The large heading is still there for a screen
 * reader, so the small copy is only for the eye.
 */
export function head(name: string, ...buttons: (HTMLElement | null | undefined)[]) {
  const small = el('span', 'top-name', el('span', 'material', name))
  small.setAttribute('aria-hidden', 'true')
  return el('div', 'top', small, ...buttons)
}

/**
 * Makes the bars of a page follow its scrolling as those of iOS do. Scrolling down folds the
 * tabs into the one that is open, scrolling up or a touch opens them again, and the page's
 * name moves into the head when the large one is out of sight. Nothing changes size: the
 * parts fade, move and grow (styles/bars.css), so the page behind never shifts.
 */
export function chrome(page: HTMLElement) {
  const scroll = page.querySelector<HTMLElement>('.page-scroll')
  if (!scroll) return
  const large = page.querySelector('.top') && scroll.querySelector('h1, .wordmark')
  if (large) {
    // The large name has left once it is behind the floating buttons, below any status bar.
    const clear = Number.parseFloat(getComputedStyle(scroll).paddingTop) + PASSED
    new IntersectionObserver(([entry]) => page.classList.toggle('named', !!entry && !entry.isIntersecting), {
      root: scroll,
      rootMargin: `${-clear}px 0px 0px`,
    }).observe(large)
  }

  const tabs = page.querySelector<HTMLElement>('.tabs')
  // While someone is talking to Kucino the field and the tabs stay as they are.
  if (!tabs || page.querySelector('.composing')) return
  const fold = (on: boolean) => page.classList.toggle('folded', on)
  let last: number | null = null
  let turned = 0
  // Opened by hand, the tabs stay until the thumb has travelled down again from here.
  const open = () => {
    turned = last ?? 0
    fold(false)
  }
  scroll.addEventListener(
    'scroll',
    () => {
      // A bounce past either end is not a change of mind.
      const furthest = scroll.scrollHeight - scroll.clientHeight
      const at = Math.min(Math.max(scroll.scrollTop, 0), furthest)
      // The first event is often the page returning to where it was left.
      if (last === null) turned = at
      else if (at > last !== last > turned) turned = last
      last = at
      // The tabs never fold away from under a keyboard's focus.
      if (at < TOP || turned - at > BACK || tabs.querySelector(':focus-visible')) fold(false)
      else if (at - turned > AWAY) fold(true)
    },
    { passive: true },
  )
  page.querySelector('.fold')?.addEventListener('click', open)
  // Folded tabs can still be reached with a keyboard or a screen reader, and then they show.
  tabs.addEventListener('focusin', open)
}
