import { ChefHat, House, NotebookPen, Search } from 'lucide'
import { el, type Glyph, icon, t } from '../ui.ts'
import { glass } from './material.ts'

export type Tab = 'home' | 'explore' | 'plan' | 'chefs'
const TABS: readonly { tab: Tab; href: string; glyph: Glyph; label: () => string }[] = [
  { tab: 'home', href: '#/', glyph: House, label: () => t('Home', 'Home', 'Home') },
  { tab: 'explore', href: '#/explore', glyph: Search, label: () => t('Explore', 'Tuklasin', 'Esplora') },
  { tab: 'plan', href: '#/plan', glyph: NotebookPen, label: () => t('AI Plan', 'AI Plan', 'Piano AI') },
  { tab: 'chefs', href: '#/chefs', glyph: ChefHat, label: () => t('Chefs', 'Mga chef', 'Chef') },
]
export function tabBar(current: Tab) {
  const links = TABS.map(({ tab, href, glyph, label }) => {
    const anchor = el('a', 'tab-link', icon(glyph, 21), el('span', '', label()))
    anchor.href = href
    if (tab === current) anchor.setAttribute('aria-current', 'page')
    return anchor
  })
  const nav = glass(el('nav', 'tabs', ...links))
  nav.setAttribute('aria-label', t('Main', 'Pangunahin', 'Principale'))
  return nav
}
