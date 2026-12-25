import {
  Chat,
  ChatFill,
  ChefHat,
  ChefHatFill,
  Compass,
  CompassFill,
  type Glyph,
  House,
  HouseFill,
} from '../icons.ts'
import { el, icon, t } from '../ui.ts'

export type Tab = 'home' | 'explore' | 'plan' | 'chefs'
/** Each tab has a soft shape, and a solid one for when it is open. */
const TABS: readonly { tab: Tab; href: string; glyph: Glyph; open: Glyph; label: () => string }[] = [
  { tab: 'home', href: '#/', glyph: House, open: HouseFill, label: () => t('Home', 'Home', 'Home') },
  {
    tab: 'explore',
    href: '#/explore',
    glyph: Compass,
    open: CompassFill,
    label: () => t('Explore', 'Tuklasin', 'Esplora'),
  },
  {
    tab: 'plan',
    href: '#/plan',
    glyph: Chat,
    open: ChatFill,
    label: () => t('AI Plan', 'AI Plan', 'Piano AI'),
  },
  {
    tab: 'chefs',
    href: '#/chefs',
    glyph: ChefHat,
    open: ChefHatFill,
    label: () => t('Chefs', 'Mga chef', 'Chef'),
  },
]
const ICON = 27
/** Icons only: each link carries its name for screen readers and as a tooltip. */
export function tabRow(current: Tab) {
  const links = TABS.map(({ tab, href, glyph, open, label }) => {
    const anchor = el('a', 'tab-link', icon(tab === current ? open : glyph, ICON), el('span', 'sr', label()))
    anchor.href = href
    anchor.title = label()
    if (tab === current) anchor.setAttribute('aria-current', 'page')
    return anchor
  })
  const nav = el('nav', 'tabs', ...links)
  nav.setAttribute('aria-label', t('Main', 'Pangunahin', 'Principale'))
  return nav
}
