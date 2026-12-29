/**
 * Whether signing in is offered here, who is signed in, and what is kept without signing in. The kitchen
 * says it once the server has (data.ts); the pages only read it. Where nobody can sign in, there
 * are no limits: nobody is told to sign in where that cannot be done.
 */
import { type Door, GUEST } from '../../../packages/contracts/account.ts'
import type { Dated } from '../week/days.ts'

export const ACCOUNT = '#/account'
export const closed = (): Door => ({ person: null, accounts: false, guest: GUEST })
let door = closed()

export const theDoor = () => door
export function setDoor(next: Door) {
  door = next
}
/** A copy kept on the device, for a start without a connection. Anything odd in it is a closed door. */
export function readDoor(kept: unknown): Door {
  if (typeof kept !== 'object' || kept === null) return closed()
  const accounts = Reflect.get(kept, 'accounts') === true
  const person: unknown = Reflect.get(kept, 'person')
  const email: unknown = typeof person === 'object' && person !== null ? Reflect.get(person, 'email') : null
  const id: unknown = typeof person === 'object' && person !== null ? Reflect.get(person, 'id') : null
  if (!accounts || typeof email !== 'string' || typeof id !== 'string') return { ...closed(), accounts }
  return { ...closed(), accounts, person: { id, email } }
}
/**
 * What this person may keep at most, or nothing where there is no limit. The numbers are the
 * owner's settings and the rule is the one the server holds to as well (plans/state.ts); this
 * file only asks. Set by the kitchen, so that the door does not have to know about plans.
 */
export type Limits = { hearts: number | null; days: number | null } | null
let limits: () => Limits = () =>
  door.accounts && !door.person ? { hearts: GUEST.saved, days: GUEST.plannedDays } : null
export function setLimits(now: () => Limits) {
  limits = now
}
export const theLimits = () => limits()
/** Held to a limit at all. */
export const limited = () => limits() !== null
export function heartsFull(saved: number) {
  const most = limits()?.hearts ?? null
  return most !== null && saved >= most
}
/** Whether more days would be planned than are kept without a plan. Days that were there before stay. */
export function daysFull(before: Dated, after: Dated) {
  const most = limits()?.days ?? null
  return most !== null && Object.keys(after).length > most && Object.keys(after).some((day) => !before[day])
}
/** The days that may be kept of a new week: what was planned already, then the earliest. */
export function firstDays(before: Dated, after: Dated): Dated {
  const days = Object.keys(after).sort((a, b) => Number(!before[a]) - Number(!before[b]) || (a < b ? -1 : 1))
  const most = limits()?.days ?? days.length
  const room = Math.max(most, days.filter((day) => before[day]).length)
  const kept = new Set(days.slice(0, room))
  return Object.fromEntries(Object.entries(after).filter(([day]) => kept.has(day)))
}
