import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import type { KeptWeek } from '../../../packages/contracts/account.ts'
import type { Standing } from '../../../packages/domain/standing.ts'
import { body } from '../http.ts'
import { mayPlan } from '../settings/apply.ts'
import { StoreError } from '../storage/errors.ts'
import type { Accounts, Signed } from './door.ts'
import { type Kitchen, weekDays } from './kitchen.ts'

const nothing = z.strictObject({})
const week = z.strictObject({
  revision: z.int().min(0).max(1_000_000_000),
  // Dishes by day and meal, and nothing else: who eats and what they must not eat stays on the device.
  days: weekDays,
})
export const said = ({ id, email }: Signed) => ({ id, email })

/**
 * What everybody may have, signed in or not: the recipes, the menu, a plan worked out afresh, and
 * the door itself. Here nobody waits for the project, and nobody can make the server ask it.
 */
export function forEverybody(method: string | undefined, path: string) {
  if (method === 'GET')
    return (
      path === '/v1/recipes' ||
      path.startsWith('/v1/recipes/') ||
      path.startsWith('/v1/menu/') ||
      path === '/v1/popular'
    )
  return (
    method === 'POST' &&
    ['/v1/plans/generate', '/v1/plans/week', '/v1/account/code', '/v1/account/enter'].includes(path)
  )
}

/**
 * Whoever cannot be told just now is neither a guest nor signed in: the project is away, or, with
 * `renew` false, the answer would need asking it.
 */
export async function whoIs(
  accounts: Accounts | null,
  req: IncomingMessage,
  res: ServerResponse,
  caller: string,
  renew: boolean,
) {
  if (!accounts) return null
  return accounts.person(req, res, caller, renew).catch((error: unknown) => {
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
    return { left: true, ended: await accounts.leave(req, res, signed, caller) }
  }
  if (asked === 'DELETE /v1/account') {
    if (!signed) throw new StoreError(401, 'sign_in')
    await accounts.remove(req, res, signed)
    return { deleted: true }
  }
  throw new StoreError(404, 'unavailable')
}

/** `GET|PUT /v1/me/week`: the plan of a signed-in person. A guest's plan is on the guest's device. */
export async function keptWeek(
  kitchen: Kitchen | null,
  req: IncomingMessage,
  held: Standing | null,
): Promise<KeptWeek> {
  if (!kitchen) throw new StoreError(401, 'sign_in')
  if (req.method === 'GET') return kitchen.week()
  if (req.method !== 'PUT') throw new StoreError(404, 'unavailable')
  const next = await body(req, week)
  // Only somebody held to a limit is looked up once more: what was planned before stays theirs.
  if (held?.go === 'plan' || held?.limits?.days)
    mayPlan(held, Object.keys((await kitchen.week()).days), Object.keys(next.days))
  return kitchen.keepWeek(next)
}
