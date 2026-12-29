import type { Source } from './plan-of.ts'
import type { Section, Settings } from './settings.ts'

/**
 * What the owner console and its server say to each other, under `/owner/v1`. The console is a
 * page of its own; nothing here is ever part of the app.
 *
 * Every call needs the header `x-kucino: owner`. Every call but `enter` needs the cookie that
 * `enter` sets, and every call below the line needs the second factor behind it.
 */

/** Where somebody stands: the second factor is still to be set up, still to be given, or done. */
export type Step = 'enrol' | 'verify' | 'in'
/**
 * `POST enter`, `POST verify`, `GET me`. `until`: when this sign-in ends by itself (ms), an hour at
 * most. `setup`: this is the first set-up, begun with the set-up code from the project's SQL
 * editor; `POST factor` and `POST verify` then need that code again (`{setup}`).
 */
export type Me = { step: Step; email: string; until: number; setup: boolean }
/** `POST factor`: shown once. `qr` is an SVG picture as text: show it as an image, never as markup. */
export type Enrolment = { qr: string; secret: string }

/**
 * One person as the console sees them. Counts, never which dishes; nothing of allergies or diet.
 * Times in ISO 8601. `until` null with a plan: it has no end.
 */
export type OwnerPerson = {
  id: string
  email: string
  joined: string
  lastSeen: string | null
  owner: boolean
  plan: 'free' | 'premium'
  source: Source | null
  until: string | null
  hearts: number
  meals: number
}
/** `GET people?starts=&after=`: fifty at a time, by address. `next` goes into `after`. */
export type People = { people: OwnerPerson[]; next: string | null }

export type Kept<S extends Section> = { value: Settings[S]; revision: number; updatedAt: string | null }
/** `GET settings`. `fixed`: what can never be set here, for the console to say so. */
export type OwnerSettings = {
  sections: { [S in Section]: Kept<S> }
  defaults: Settings
  fixed: readonly string[]
}
/** `PUT settings/<section>`: the whole section, with the revision it was read at. */
export type Write<S extends Section> = { value: Settings[S]; revision: number }

export const DEEDS = ['settings_written', 'plan_given', 'plan_ended', 'person_deleted'] as const
/**
 * A line of the log. `owner` and `person` are addresses, null once that account is gone. Of a
 * deleted person the line says only that a person was deleted.
 */
export type LogLine = {
  id: number
  at: string
  owner: string | null
  what: (typeof DEEDS)[number]
  subject: string | null
  person: string | null
  before: unknown
  after: unknown
}
/** `GET log?before=`: newest first, fifty at a time. `next` goes into `before`. */
export type Log = { lines: LogLine[]; next: number | null }

/** `GET dishes`: every dish by id and name, for picking. `cooked`: it has a step-by-step recipe in 3D. */
export type Dishes = { dishes: { id: string; name: string; cooked: boolean }[] }

/** What the console says about what it cannot set. */
export const FIXED = [
  'Allergy notices',
  'Disclaimers',
  'Food-safety steps',
  'Legal texts',
  'Keys and passwords',
  '3D models and pictures',
] as const

/**
 * Refusals, as `code` of the usual error answer:
 * 401 `wrong` (enter: wrong password, or no owner: nobody can tell which; verify: wrong code),
 * 401 `sign_in` (no sign-in, or it ended), 403 `no_owner` (signed in, and not let in),
 * 403 `second_factor` (the code is still to be given), 404 `unavailable`,
 * 409 `enrolled` | `not_enrolled` | `bought` | `is_owner` | `revision_conflict` | `no_purchase_yet`,
 * 422 `wrong_address` | `wrong_time` | `unknown_dish` | `invalid_request`, 429 `too_soon`,
 * 503 `accounts_unavailable`.
 */
export type Refusal =
  | ('wrong' | 'sign_in' | 'no_owner' | 'second_factor' | 'unavailable' | 'enrolled' | 'bought')
  | ('not_enrolled' | 'is_owner' | 'revision_conflict' | 'no_purchase_yet' | 'wrong_address' | 'wrong_time')
  | ('unknown_dish' | 'invalid_request' | 'too_soon' | 'accounts_unavailable')
