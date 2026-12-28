/**
 * The week of a signed-in person, on every device. The planner on this device stays what the
 * pages read and write. This only carries changes to the server and back. Two devices may change
 * the same week: each change is one meal of one day, and both are kept.
 */
import type { KeptWeek } from '../../../packages/contracts/account.ts'
import type { Kitchen } from '../data.ts'
import { preference, stored } from '../ui.ts'
import { caughtUp, type Dated, readWeek, sameDays } from './days.ts'
import { BASE, keepWeek, onWeek, theWeek } from './store.ts'

const QUIET = 900
/** Another device may write between the look and the change. Then it looks again, and not forever. */
const TRIES = 3

const clean = (days: unknown, today: Date): Dated => readWeek(JSON.stringify(days ?? null), today)
/** The week as this device and the server last agreed on it. */
const base = (today: Date) => readWeek(stored(BASE), today)

export type Talk = {
  read: () => Promise<KeptWeek>
  /** Nothing where another device wrote meanwhile. */
  write: (week: KeptWeek) => Promise<KeptWeek | null>
}
/** One round: what the server has, with what was changed here since the two agreed. */
export async function agree(talk: Talk, today = new Date()) {
  for (let tries = 0; tries < TRIES; tries++) {
    const { revision, days } = await talk.read()
    const theirs = clean(days, today)
    const mine = theWeek(today)
    const both = caughtUp(theirs, base(today), mine)
    if (!sameDays(both, theirs) && !(await talk.write({ revision, days: { ...both } }))) continue
    // A meal may have been changed on the page while the server was asked. It goes with the next round.
    const later = theWeek(today)
    const now = sameDays(later, mine) ? both : caughtUp(both, mine, later)
    preference(BASE, JSON.stringify(both))
    if (!sameDays(now, later)) keepWeek(now)
    return sameDays(now, both)
  }
  return false
}
/** Follows the week for as long as the app is open. */
export function followWeek(kitchen: Kitchen) {
  let timer = 0
  let busy: Promise<void> | null = null
  let again = false
  const round = () => {
    if (busy) {
      again = true
      return
    }
    if (kitchen.denied || kitchen.disconnected || !navigator.onLine) return
    busy = agree(kitchen.keptWeek)
      .then((settled) => {
        again ||= !settled
      })
      // It stays on this device and is tried again after the next change, or when the app is looked at.
      .catch(() => {})
      .finally(() => {
        busy = null
        if (again) soon()
        again = false
      })
  }
  function soon() {
    clearTimeout(timer)
    timer = window.setTimeout(round, QUIET)
  }
  onWeek(soon)
  window.addEventListener('online', soon)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) soon()
  })
  round()
}
