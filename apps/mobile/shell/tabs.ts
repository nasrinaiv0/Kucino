import { CalendarHeart, Chats, ChefHat, type Glyph, House, Tiles } from '../icons.ts'
import { partOn } from '../plans/state.ts'
import { el, icon, t } from '../ui.ts'
import { wanted } from './engine.ts'
import { lens } from './lens.ts'
import { glass } from './material.ts'

export type Tab = 'home' | 'explore' | 'plan' | 'week' | 'chefs'
export const plannerName = () => t('Planner', 'Planner', 'Settimana')
export const planName = () => t('AI Plan', 'AI Plan', 'Piano AI')
const TABS: readonly { tab: Tab; href: string; glyph: Glyph; label: () => string }[] = [
  { tab: 'home', href: '#/', glyph: House, label: () => t('Home', 'Home', 'Home') },
  {
    tab: 'explore',
    href: '#/explore',
    glyph: Tiles,
    label: () => t('Explore', 'Tuklasin', 'Esplora'),
  },
  {
    tab: 'plan',
    href: '#/plan',
    glyph: Chats,
    label: planName,
  },
  {
    tab: 'week',
    href: '#/planner',
    glyph: CalendarHeart,
    label: plannerName,
  },
  {
    tab: 'chefs',
    href: '#/chefs',
    glyph: ChefHat,
    label: () => t('Chefs', 'Mga chef', 'Chef'),
  },
]
const ICON = 28
/** The tab last open, so the page's own pill can set out from there. */
let last = -1
let tabs: { parts: readonly HTMLElement[]; show: (at: number) => void; of: string } | undefined
/** The tabs there are: a part the owner switched off has none. */
const there = () =>
  TABS.filter(({ tab }) => !(tab === 'plan' && !partOn('chat')) && !(tab === 'week' && !partOn('planner')))

/** Icons only, but where there is room for names (styles/room.css): each link always carries its own for screen readers. */
function make(TABS: ReturnType<typeof there>) {
  const parts = TABS.map(({ href, glyph, label }) => {
    const name = el('span', 'tab-name')
    const link = el('a', 'tab-link', icon(glyph, ICON), name)
    link.href = href
    return { link, name, label }
  })
  const links = parts.map(({ link }) => link)
  const pill = el('span', 'tab-pill')
  const nav = el('nav', 'tabs', pill, ...links)
  const bead = el('span', 'tab-drop')
  bead.style.setProperty('--count', `${links.length}`)
  nav.style.setProperty('--count', `${links.length}`)
  const chosen = () => links.findIndex((link) => link.hasAttribute('aria-current'))
  const row = { bar: nav, parts: links, pill, bead, chosen, choose: (index: number) => links[index]?.click() }
  const { part, follow } = lens(row)
  if (!wanted())
    // Until it is there, and without it, a tab opens by a tap as ever.
    void import('./drop.ts').then(
      ({ drop }) => drop(row),
      () => {},
    )
  // Only for a finger or a mouse: to everyone else the tabs never went away.
  const fold = el('button', 'fold')
  fold.type = 'button'
  fold.tabIndex = -1
  fold.setAttribute('aria-hidden', 'true')
  const show = (at: number) => {
    nav.setAttribute('aria-label', t('Main', 'Pangunahin', 'Principale'))
    for (const [index, { link, name, label }] of parts.entries()) {
      name.textContent = label()
      link.title = label()
      if (index === at) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    pill.style.setProperty('--at', `${at}`)
    pill.style.setProperty('--from', `${last < 0 ? 0 : last - at}`)
    last = at
    const canvas = fold.querySelector(':scope > canvas')
    fold.replaceChildren(...(canvas ? [canvas] : []), icon(TABS[at]?.glyph ?? House, ICON))
    follow()
  }
  return { parts: [glass(nav, part), bead, glass(fold)], show, of: TABS.map(({ tab }) => tab).join() }
}
/** The place a page keeps for the tabs, and which of them it belongs to. */
export function tabSeat(current: Tab) {
  const seat = el('div', 'seat')
  seat.dataset.tab = current
  return seat
}
/**
 * Seats the tabs on the page that comes. There is one set of them, on one piece of glass, and it
 * goes along from page to page. So the glass never has to be drawn again, and its lens finishes
 * on the next page what it began on the last. They must not leave the old page any earlier: the
 * kit gives up glass that is off the page when a frame is drawn.
 */
export function takeSeat(page: HTMLElement) {
  const seat = page.querySelector<HTMLElement>('.seat')
  const now = there()
  const at = now.findIndex(({ tab }) => tab === seat?.dataset.tab)
  if (!seat || at < 0) return
  if (tabs && tabs.of !== now.map(({ tab }) => tab).join()) {
    // The owner switched a part on or off: the row is made anew, without or with its tab.
    for (const part of tabs.parts) part.remove()
    tabs = undefined
    last = -1
  }
  tabs ??= make(now)
  // Moving an element takes the keyboard off it: whoever was on a tab is still on it afterwards.
  const held = document.activeElement
  seat.style.setProperty('--count', `${now.length}`)
  seat.append(...tabs.parts)
  if (held instanceof HTMLElement && held !== document.activeElement && seat.contains(held))
    held.focus({ preventScroll: true })
  tabs.show(at)
}
