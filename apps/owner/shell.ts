import { History, Person, Settings } from '../mobile/icons.ts'
import { el, icon } from './dom.ts'
import { historyPage } from './history.ts'
import { Leave, People } from './icons.ts'
import { closeSheet, menu } from './overlay.ts'
import { peoplePage } from './people/page.ts'
import { hrefOf, type Route, readRoute } from './route.ts'
import { settingsPage } from './settings/page.ts'

/** A page while it is open. `go`: the address changed within it. `close`: it is being left. */
export type Page = { node: HTMLElement; go?: (route: Route) => void; close?: () => void }
export type Inside = { node: HTMLElement; close: () => void }

const TABS = [
  { page: 'people', name: 'People', glyph: People, make: peoplePage },
  { page: 'settings', name: 'Settings', glyph: Settings, make: settingsPage },
  { page: 'history', name: 'History', glyph: History, make: historyPage },
] as const

/** Everything behind the sign-in: the name, three tabs, the menu, and the page that is open. */
export function inside(email: string, leave: () => void): Inside {
  const main = el('main', 'page')
  const tabs = TABS.map(({ page, name, glyph }) => {
    const link = el('a', 'tab', icon(glyph), el('span', '', name))
    link.href = hrefOf(page === 'people' ? { page, id: null } : { page })
    return { page, name, link }
  })
  const nav = el('nav', 'tabs', ...tabs.map(({ link }) => link))
  nav.setAttribute('aria-label', 'Pages')
  const account = menu(
    'Your sign-in',
    [{ name: 'Leave', glyph: Leave, go: leave }],
    Person,
    el('p', 'menu-head', email),
  )
  const top = el('header', 'top', el('span', 'brand', 'Kucino'), nav, account)
  let open: { name: Route['page']; page: Page } | null = null

  function follow(first = false) {
    closeSheet()
    const route = readRoute(location.hash)
    for (const { page, link } of tabs) {
      if (page === route.page) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    if (open?.name === route.page) return open.page.go?.(route)
    open?.page.close?.()
    const tab = TABS.find(({ page }) => page === route.page) ?? TABS[0]
    const page = tab.make(route, email)
    open = { name: route.page, page }
    document.title = `${tab.name} · Kucino owner`
    main.replaceChildren(page.node)
    if (first) return
    window.scrollTo(0, 0)
    main.querySelector('h1')?.focus({ preventScroll: true })
  }
  const turned = () => follow()
  window.addEventListener('hashchange', turned)
  follow(true)
  return {
    node: el('div', 'inside', top, main),
    close() {
      window.removeEventListener('hashchange', turned)
      open?.page.close?.()
    },
  }
}
