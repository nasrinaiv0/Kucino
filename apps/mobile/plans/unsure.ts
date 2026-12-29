/**
 * The free days are over and Kucino cannot be asked whether there is a plan. Somebody who may have
 * paid is never asked to pay again: only to try again.
 */
import { Refresh } from '../icons.ts'
import { head } from '../shell/chrome.ts'
import type { Page } from '../shell/page.ts'
import { action, el, t } from '../ui.ts'

export function unsurePage(again: () => void): Page {
  const title = t(
    'Your plan could not be checked',
    'Hindi masuri ang plan mo',
    'Non riesco a verificare il piano',
  )
  const root = el(
    'main',
    'page unsure',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', title)),
      el(
        'p',
        'quiet',
        t(
          'Check your connection. All you saved is still here.',
          'Tingnan ang koneksyon mo. Narito pa rin ang lahat ng na-save mo.',
          'Controlla la connessione. Quello che hai salvato è ancora qui.',
        ),
      ),
      action(t('Try again', 'Subukan muli', 'Riprova'), Refresh, again),
    ),
    head('Kucino'),
  )
  return { root, title: `${title} · Kucino` }
}
