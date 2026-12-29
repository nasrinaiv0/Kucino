import type { Known } from '../contracts/plan-of.ts'
import type { Settings } from '../contracts/settings.ts'

const DAY = 86_400_000
/** How long the last answer of the project about somebody's plan is believed while it does not answer. */
export const HOLDS = 3 * DAY

export type Asked = {
  now: number
  /** The first day Kucino was used on this device. */
  firstDay: number
  /** Whether signing in is offered at all. Where it is not, nobody is held to anything. */
  accounts: boolean
  signedIn: boolean
  plans: Settings['plans']
  limits: Settings['limits']
  /** The last answer of the project about this person. `null`: there never was one. */
  known: Known | null
}
export type Standing = {
  /**
   * `on`: Kucino is used. `plan`: the free days are over and there is no plan, so the plan page is
   * shown. `retry`: the days are over and whether there is a plan cannot be found out: a plain
   * message with "Try again", never the plan page for somebody who may have paid.
   */
  go: 'on' | 'plan' | 'retry'
  premium: boolean
  /** Free days left, today included. `null`: no days are counted. */
  daysLeft: number | null
  /** What is kept at most. `null`: no limit. */
  limits: Settings['limits'] | null
}

/**
 * May this person go on, and with what? The ONE place that decides it, for the page and for the
 * server alike. It only reads what it is given: no clock, no storage, no network.
 *
 * - Where nobody can sign in, there are no limits and no days: Kucino as before accounts.
 * - A plan that runs lifts every limit. The project's last answer holds for three days while it
 *   does not answer, so that nobody who paid is locked out by an outage, or let in for ever by one.
 * - While plans are not required (the built-in setting), signing in lifts the limits, nobody
 *   counts days, and nobody hears of plans.
 * - Once they are required: the limits hold signed in or not, the free days count from the first
 *   day on the device or the day the account was made, whichever is earlier, and after them a
 *   plan is needed. Signing in alone does not lengthen them.
 *
 * A clock that was set back gives no more than the free days, and never fewer than were left.
 */
export function standing(asked: Asked): Standing {
  const { now, accounts, signedIn, plans, limits, known } = asked
  if (!accounts) return { go: 'on', premium: false, daysLeft: null, limits: null }
  const fresh = signedIn && known !== null && now - known.at <= HOLDS
  const premium =
    fresh && known.plan.kind === 'premium' && (known.plan.until === null || known.plan.until > now)
  if (premium) return { go: 'on', premium: true, daysLeft: null, limits: null }
  if (!plans.required) return { go: 'on', premium: false, daysLeft: null, limits: signedIn ? null : limits }
  const first = signedIn && known ? Math.min(asked.firstDay, known.joined) : asked.firstDay
  const used = Math.max(0, Math.floor((now - first) / DAY))
  const daysLeft = Math.max(0, plans.freeDays - used)
  if (daysLeft > 0) return { go: 'on', premium: false, daysLeft, limits }
  // Signed in, and the project has not said within three days what this person's plan is.
  return { go: signedIn && !fresh ? 'retry' : 'plan', premium: false, daysLeft: 0, limits }
}
