import type { z } from 'zod'
import { refusal } from './reads.ts'
import type { Trouble } from './words.ts'

export type Answer<T> = { kind: 'ok'; value: T } | { kind: 'refused'; code: Trouble }
type Ask = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  last?: boolean
}

/** These end the sign-in on this page, whatever was asked. */
const OVER: readonly Trouble[] = ['sign_in', 'no_owner', 'second_factor']
let over: (code: Trouble) => void = () => {}
/** Told once a call finds out that this sign-in opens nothing any more. */
export function whenOver(tell: (code: Trouble) => void) {
  over = tell
}
const LONGEST = 20_000

/**
 * One call to the console's own server. It never throws: an answer that fits, or the reason why
 * there is none. `last`: sent while the page is being left.
 */
export async function ask<T extends z.ZodType>(
  reads: T,
  path: string,
  { method = 'GET', body, signal, last }: Ask = {},
): Promise<Answer<z.output<T>>> {
  const patience = AbortSignal.timeout(LONGEST)
  const answer = await fetch(`/owner/v1/${path}`, {
    method,
    headers: { 'x-kucino': 'owner', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    keepalive: last ?? false,
    signal: signal ? AbortSignal.any([signal, patience]) : patience,
  }).then(
    async (got) => ({ good: got.ok, said: (await got.json().catch(() => null)) as unknown }),
    () => null,
  )
  if (!answer) return { kind: 'refused', code: 'offline' }
  if (answer.good) {
    const read = reads.safeParse(answer.said)
    return read.success ? { kind: 'ok', value: read.data } : { kind: 'refused', code: 'accounts_unavailable' }
  }
  const code = refusal.safeParse(answer.said).data?.code ?? 'accounts_unavailable'
  if (OVER.includes(code)) over(code)
  return { kind: 'refused', code }
}
