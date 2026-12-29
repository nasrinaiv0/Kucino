/**
 * What the owner set, and where this person stands with plans. The kitchen says it once the
 * server has (data.ts); pages only read it. It is kept on the device as well, so that a start
 * without a connection knows the last answer: a plan that was known holds for three days.
 *
 * This is the state and the rule only. The page that offers plans, and the shop behind it, are
 * not here (apps/mobile/plans/shop.ts is theirs).
 */
import { type Known, readKnown, type Source } from '../../../packages/contracts/plan-of.ts'
import {
  DEFAULTS,
  noticeNow,
  type Part,
  readPlain,
  type Settings,
} from '../../../packages/contracts/settings-plain.ts'
import { type Standing, standing } from '../../../packages/domain/standing.ts'
import { setLimits, theDoor } from '../account/door.ts'
import { handler } from '../shell/native.ts'
import { say } from '../shell/phone.ts'
import { forget, preference, stored } from '../ui.ts'

const FIRST = 'kucino-first-day'
const SET = 'kucino-owner-set'
const PLAN = 'kucino-premium'
let settings: Settings = DEFAULTS
let known: Known | null = null
let heard: (() => void)[] = []

function parsed(text: string | null): unknown {
  try {
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}
/**
 * The first day Kucino was used on this device. Kept on the device and nowhere else: clearing the
 * browser begins it again, and nothing is done against that. While no plan is needed there is
 * nothing to count, so nothing is kept: the free days begin when the owner asks for plans.
 */
export function firstDay(now = Date.now()): number {
  if (!settings.plans.required) return now
  const kept = Number(stored(FIRST))
  if (Number.isFinite(kept) && kept > 0) return Math.min(kept, now)
  preference(FIRST, String(now))
  return now
}
/** From the device, as the app starts. */
export function recallPlans() {
  settings = readPlain(parsed(stored(SET)))
  known = readKnown(parsed(stored(PLAN)))
}
/**
 * What `POST /v1/demo` said. `plans.known` is the project's answer of this very moment, or
 * nothing: then the last one kept here stays, unless nobody is signed in any more.
 */
export function hearPlans(told: { settings?: unknown; plans?: unknown }, signedIn: boolean) {
  const plans: unknown = told.plans
  const said = typeof plans === 'object' && plans !== null ? readKnown(Reflect.get(plans, 'known')) : null
  // A server without a project says nothing of settings: everything is as built.
  settings = readPlain(told.settings)
  if (!signedIn) known = null
  else if (said) known = said
  if (told.settings === undefined) forget(SET)
  else preference(SET, JSON.stringify(settings))
  if (known) preference(PLAN, JSON.stringify(known))
  else forget(PLAN)
  for (const tell of heard) tell()
}
/**
 * Signed out, or another person: what was known of the plan goes. With "Erase my data" (`all`)
 * the owner's settings kept here go too; the server says them again at the next start. The first
 * day stays while plans are needed, or erasing would begin the free days again.
 */
export function forgetPlan(all = false) {
  known = null
  forget(PLAN)
  if (!all) return
  forget(SET)
  if (!settings.plans.required) forget(FIRST)
}
/** Called whenever the settings or the plan may have changed. */
export function onPlans(tell: () => void) {
  heard = [...heard, tell]
}
export const theSettings = () => settings
export const partOn = (part: Part) => settings.parts[part]
/** May this person go on, and with what limits: the one rule (packages/domain/standing.ts). */
export function standingNow(now = Date.now()): Standing {
  const { accounts, person } = theDoor()
  return standing({
    ...{ now, firstDay: firstDay(now), accounts, signedIn: !!person },
    ...{ plans: settings.plans, limits: settings.limits, known },
  })
}
setLimits(() => standingNow().limits)
/** The store that goes on charging this person, or nothing: no plan, or one that was given. */
export function paidAt(): Exclude<Source, 'gift'> | null {
  const { source } = known?.plan ?? { source: null }
  return standingNow().premium && source !== 'gift' ? source : null
}
/**
 * Opens the store's own page for ending the plan, where this phone is of the store that sold it.
 * The shop itself is fetched late (wire.ts), and the account page must not wait for it.
 */
export function endPlan(): (() => void) | null {
  const [store, apple] = [paidAt(), handler('shop')]
  const order = { do: 'manage' }
  if (store === 'apple') return apple && (() => apple(order))
  const android = document.documentElement.dataset.phone === 'android'
  return store === 'google' && android ? () => say(JSON.stringify(order)) : null
}
/** A dish that is not shown here: hidden for everybody, or only for a plan this person has not. */
export function withheld(id: string) {
  const { hidden, premium } = settings.dishes
  return hidden.includes(id) || (premium.includes(id) && !standingNow().premium)
}
export const shownDishes = <T extends { id: string }>(dishes: readonly T[]): T[] =>
  dishes.filter(({ id }) => !withheld(id))
/** The owner's line for Home in this language, or nothing. Other languages read the English one. */
export function noticeLine(language: string, now = Date.now()): string {
  const notice = noticeNow(settings.notice, now)
  if (!notice) return ''
  const own = language === 'fil' ? notice.fil : language === 'it' ? notice.it : ''
  return own || notice.en
}
