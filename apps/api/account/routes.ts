import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import type { KeptWeek } from '../../../packages/contracts/account.ts'
import { WEEK } from '../../../packages/contracts/plan.ts'
import { body } from '../http.ts'
import * as request from '../requests.ts'
import { StoreError } from '../storage/errors.ts'
import type { Accounts, Signed } from './door.ts'
import type { Kitchen } from './kitchen.ts'

const nothing = z.strictObject({})
const week = z.strictObject({
  revision: z.int().min(0).max(1_000_000_000),
  // Dishes by day and meal, and nothing else: who eats and what they must not eat stays on the device.
  days: z.array(request.menu).max(WEEK),
})
export const said = ({ email, admin }: Signed) => ({ email, admin })

/** Whoever cannot be told just now, because the project is away, is neither a guest nor signed in. */
export async function whoIs(accounts: Accounts | null, req: IncomingMessage, res: ServerResponse) {
  if (!accounts) return null
  return accounts.person(req, res).catch((error: unknown) => {
    if (error instanceof StoreError && error.code === 'accounts_unavailable') return 'away' as const
    throw error
  })
}

/** `/v1/account…`: asking for a code, entering it, leaving, and deleting the account. */
export async function door(
  accounts: Accounts | null,
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  signed: Signed | null,
  caller: string,
): Promise<unknown> {
  // Switched off: there is nothing to come back to, so it is not "try again later".
  if (!accounts) throw new StoreError(404, 'accounts_unavailable')
  const asked = `${req.method} ${path}`
  if (asked === 'POST /v1/account/code') {
    await accounts.code(req, caller)
    return { sent: true }
  }
  if (asked === 'POST /v1/account/enter') {
    const now = await accounts.enter(req, res, caller)
    return { account: now.id, person: said(now) }
  }
  if (asked === 'POST /v1/account/leave') {
    await body(req, nothing)
    await accounts.leave(req, res, signed)
    return { left: true }
  }
  if (asked === 'DELETE /v1/account') {
    if (!signed) throw new StoreError(401, 'sign_in')
    await accounts.remove(res, signed)
    return { deleted: true }
  }
  throw new StoreError(404, 'unavailable')
}

/** `GET|PUT /v1/me/week`: the plan of a signed-in person. A guest's plan is on the guest's device. */
export async function keptWeek(kitchen: Kitchen | null, req: IncomingMessage): Promise<KeptWeek> {
  if (!kitchen) throw new StoreError(401, 'sign_in')
  if (req.method === 'GET') return kitchen.week()
  if (req.method === 'PUT') return kitchen.keepWeek(await body(req, week))
  throw new StoreError(404, 'unavailable')
}
