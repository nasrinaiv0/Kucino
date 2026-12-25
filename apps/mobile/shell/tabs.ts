import { Chats, ChefHat, type Glyph, House, Tiles } from '../icons.ts'
import { el, icon, t } from '../ui.ts'

export type Tab = 'home' | 'explore' | 'plan' | 'chefs'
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
    label: () => t('AI Plan', 'AI Plan', 'Piano AI'),
  },
  {
    tab: 'chefs',
    href: '#/chefs',
    glyph: ChefHat,
    label: () => t('Chefs', 'Mga chef', 'Chef'),
  },
]
const ICON = 28
export const glyphOf = (current: Tab) => icon(TABS.find(({ tab }) => tab === current)?.glyph ?? House, ICON)
/** Icons only: each link carries its name for screen readers and as a tooltip. */
export function tabRow(current: Tab) {
  const links = TABS.map(({ tab, href, glyph, label }) => {
    const anchor = el('a', 'tab-link', icon(glyph, ICON), el('span', 'sr', label()))
    anchor.href = href
    anchor.title = label()
    if (tab === current) anchor.setAttribute('aria-current', 'page')
    return anchor
  })
  const nav = el('nav', 'tabs', ...links)
  nav.setAttribute('aria-label', t('Main', 'Pangunahin', 'Principale'))
  return nav
}
