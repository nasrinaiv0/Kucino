/** The settings and the two pages under them, by their address. */
import type { Kitchen } from '../data.ts'
import { backName, ME, SETTINGS, stepBack } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { openedFrom } from '../shell/trail.ts'
import { DATA, dataPage } from './data.ts'
import { LOOK, lookPage } from './look.ts'
import { settingsPage } from './page.ts'
import type { Doing } from './yours.ts'

type Actions = Omit<Doing, 'spoken'> & { again: () => void }
/**
 * The page at `address`, shown after the page at `before`. Its arrow leads back to the page it
 * was opened from, whichever that was, and steps back in the history where that page lies right
 * behind. Returns that too, for the note in the history (shell/me.ts).
 */
export function settingsAt(address: string, before: string, kitchen: Kitchen, actions: Actions) {
  const known = [SETTINGS, LOOK, DATA].find((one) => one === address)
  if (!known) return null
  const { href, behind } = openedFrom(known, before, ME)
  const back = stepBack(href, backName(href))
  const page: Page =
    known === LOOK
      ? lookPage(back)
      : known === DATA
        ? dataPage(kitchen, back)
        : settingsPage({ ...actions, back, from: before })
  return { page, behind }
}
