import { Person } from '../icons.ts'
import { el, icon, t } from '../ui.ts'
import { backLink } from './back.ts'

/** The two pages about the person and the app itself. Neither is a tab: they lie beside the others. */
export const ME = '#/profile'
export const SETTINGS = '#/settings'
export const meName = () => t('Me', 'Ako', 'Io')
export const settingsName = () => t('Settings', 'Mga setting', 'Impostazioni')
/** The small round button that leads to "Me". */
export function meLink(cls = '') {
  const name = meName()
  const link = el('a', `circle me ${cls}`.trim(), icon(Person))
  link.href = ME
  link.setAttribute('aria-label', name)
  link.title = name
  return link
}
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
