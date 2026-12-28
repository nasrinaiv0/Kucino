/** What the server is asked about an account. How each ended is one of a few plain outcomes. */
import type { Person } from '../../../packages/contracts/account.ts'
import { ApiError, type Kitchen, request } from '../data.ts'

/** `lost`: no connection. `away`: the server, or who keeps the accounts, does not answer now. */
export type Trouble = 'wrong' | 'old' | 'soon' | 'mail' | 'away' | 'lost' | 'address' | 'ended'
export type Outcome<T> = { done: true; value: T } | { done: false; why: Trouble }

const CODES: Readonly<Record<string, Trouble>> = {
  code_wrong: 'wrong',
  code_old: 'old',
  too_soon: 'soon',
  mail_unavailable: 'mail',
  changed_profile: 'ended',
  sign_in: 'ended',
}
export function troubleOf(error: unknown): Trouble {
  if (!(error instanceof ApiError)) return 'lost'
  return CODES[error.code] ?? (error.status === 400 ? 'address' : 'away')
}
async function outcome<T>(asked: Promise<T>): Promise<Outcome<T>> {
  try {
    return { done: true, value: await asked }
  } catch (error) {
    return { done: false, why: troubleOf(error) }
  }
}
export const sendCode = (email: string) => outcome(request<{ sent: true }>('account/code', 'POST', { email }))
export async function enter(kitchen: Kitchen, email: string, code: string) {
  const answer = await outcome(request<{ person: Person }>('account/enter', 'POST', { email, code }))
  // Everything on the screen was asked for before signing in. The app starts again as this person.
  if (answer.done) await kitchen.handOver()
  return answer
}
export async function signOut(kitchen: Kitchen) {
  const answer = await outcome(request<{ left: true }>('account/leave', 'POST', {}))
  if (answer.done) await kitchen.handOver('person')
  return answer
}
export async function removeAccount(kitchen: Kitchen) {
  const answer = await outcome(
    request<{ deleted: true }>('account', 'DELETE', undefined, undefined, kitchen.number),
  )
  if (answer.done) await kitchen.handOver('all')
  return answer
}
