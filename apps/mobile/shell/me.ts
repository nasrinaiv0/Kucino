import { type Glyph, Person, Settings } from '../icons.ts'
import { el, icon, t } from '../ui.ts'
import { backLink } from './back.ts'

/** The two pages about the person and the app itself. Neither is a tab: they lie beside the others. */
export const ME = '#/profile'
export const SETTINGS = '#/settings'
export const meName = () => t('Me', 'Ako', 'Io')
export const settingsName = () => t('Settings', 'Mga setting', 'Impostazioni')
/** The pages that lie beside the tabs: about the person, about the app, and the app's papers. */
export const isBeside = (kind: string | undefined) =>
  kind === 'profile' ||
  kind === 'settings' ||
  kind === 'account' ||
  kind === 'legal' ||
  kind === 'help' ||
  kind === 'premium'
function round(href: string, name: string, glyph: Glyph, cls: string) {
  const link = el('a', `circle ${cls}`.trim(), icon(glyph))
  link.href = href
  link.setAttribute('aria-label', name)
  link.title = name
  return link
}
/** The small round button that leads to "Me". Every tab has it, and so does a recipe. */
export const meLink = (cls = '') => round(ME, meName(), Person, `me ${cls}`)
/** The one gear, at the top of "Me", that leads to the settings. */
export const gearLink = () => round(SETTINGS, settingsName(), Settings, 'gear')
/** What the round arrow of a page is called: the page it leads to where that has a name of its own. */
export const backName = (href: string) =>
  href === ME ? meName() : href === SETTINGS ? settingsName() : t('Back', 'Bumalik', 'Indietro')
/**
 * Makes a link that leads back step back as the phone's own button does, where the page behind it
 * is the one it leads to. Otherwise, as on an address opened by itself, it stays a link.
 */
export function stepping(back: HTMLAnchorElement) {
  back.addEventListener('click', (event) => {
    if (history.state?.behind !== true) return
    event.preventDefault()
    history.back()
  })
  return back
}
/** The round arrow of such a page. */
export const stepBack = (href: string, name: string) => stepping(backLink(href, name))
/** Notes on this step of the history whether the page it leads back to lies right behind it. */
export function noteBehind(behind: boolean) {
  if (history.state === null) history.replaceState({ behind }, '', location.href)
}
