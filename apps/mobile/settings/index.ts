/** The settings and the two pages under them, by their address. */
import { ACCOUNT } from '../account/door.ts'
import type { Kitchen } from '../data.ts'
import { backName, ME, SETTINGS, stepBack } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { openedFrom } from '../shell/trail.ts'
import { dataPage } from './data.ts'
import { LOOK, lookPage } from './look.ts'
import { settingsPage } from './page.ts'
import { DATA } from './words.ts'
import type { Doing } from './yours.ts'

/** The app's papers: the policies, the licences and help (legal/page.ts). */
const READING = /^#\/(?:legal\/|help$)/
type Actions = Omit<Doing, 'spoken'> & {
  again: () => void
  /** Makes the page of the account, which is fetched only when it is asked for. */
  account: ((back: HTMLElement, leave: () => void) => Page) | null
}
/**
 * The page at `address`, shown after the page at `before`. Its arrow leads back to the page it
 * was opened from, whichever that was, and steps back in the history where that page lies right
 * behind. Returns that too, for the note in the history (shell/me.ts).
 */
export function settingsAt(address: string, before: string, kitchen: Kitchen, actions: Actions) {
  const known = [SETTINGS, LOOK, DATA, ...(actions.account ? [ACCOUNT] : [])].find((one) => one === address)
  if (!known) return null
  // Coming back from a text to read is no new way in: the arrow still leads where it led before.
  const { href, behind } = openedFrom(known, READING.test(before) ? '' : before, ME)
  const back = stepBack(href, backName(href))
  const { account, ...doing } = actions
  const page: Page =
    known === ACCOUNT && account
      ? account(back, () => back.click())
      : known === LOOK
        ? lookPage(back)
        : known === DATA
          ? dataPage(kitchen, back)
          : settingsPage({ ...doing, back, from: before })
  return { page, behind }
}
