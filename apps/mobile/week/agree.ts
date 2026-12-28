/** How two devices agree on one week. No page, no storage and no server in here, so it is tested alone. */
import type { KeptWeek } from '../../../packages/contracts/account.ts'
import { caughtUp, type Dated, readWeek, sameDays } from './days.ts'

/** Another device may write between the look and the change. Then it looks again, and not forever. */
const TRIES = 3

const clean = (days: unknown, today: Date): Dated => readWeek(JSON.stringify(days ?? null), today)

export type Talk = {
  read: () => Promise<KeptWeek>
  /** Nothing where another device wrote meanwhile. */
  write: (week: KeptWeek) => Promise<KeptWeek | null>
}
/** The planner on this device, and the week as this device and the server last agreed on it. */
export type Shelf = {
  mine: () => Dated
  keep: (week: Dated) => void
  base: () => Dated
  settle: (week: Dated) => void
}
/** One round: what the server has, with what was changed here since the two agreed. */
export async function agree(talk: Talk, shelf: Shelf, today: Date) {
  for (let tries = 0; tries < TRIES; tries++) {
    const { revision, days } = await talk.read()
    const theirs = clean(days, today)
    const mine = shelf.mine()
    const both = caughtUp(theirs, shelf.base(), mine)
    if (!sameDays(both, theirs) && !(await talk.write({ revision, days: { ...both } }))) continue
    // A meal may have been changed on the page while the server was asked. It goes with the next round.
    const later = shelf.mine()
    const now = sameDays(later, mine) ? both : caughtUp(both, mine, later)
    shelf.settle(both)
    if (!sameDays(now, later)) shelf.keep(now)
    return sameDays(now, both)
  }
  return false
}
