import type { DayMenu } from './plan.ts'

/**
 * What somebody who is not signed in may keep: so many saved dishes and so many planned days.
 * Somebody signed in has no such limit. The page holds to it, because without a sign-in the things
 * are on the person's own device. The server only says the numbers, in the answer to `POST /v1/demo`.
 */
export const GUEST = { saved: 20, plannedDays: 3 } as const

/** Who is signed in. `id` is the random number of the account: the stores get it with a purchase, and nothing else. */
export type Person = { id: string; email: string }

/** Added to the answer of `POST /v1/demo`. */
export type Door = {
  /** Nothing when nobody is signed in. */
  person: Person | null
  /** Whether signing in is offered at all. Where it is not, nobody is held to a limit. */
  accounts: boolean
  guest: typeof GUEST
}

/**
 * The dishes of a week by day and meal, as a signed-in person keeps them. Nothing about who eats.
 * Each day is named, "2026-12-26" on the person's own calendar: without that a week kept on Monday
 * and opened on another device on Wednesday would stand two days off.
 */
export type KeptWeek = {
  /** 0 as long as nothing was kept. Sent back with a change, so two devices cannot write over each other. */
  revision: number
  days: Record<string, DayMenu>
}

/** What the page puts into words. Each comes as `code` of an error answer. */
export const ACCOUNT_ERRORS = [
  'code_wrong',
  'code_old',
  'too_soon',
  'mail_unavailable',
  'accounts_unavailable',
] as const
