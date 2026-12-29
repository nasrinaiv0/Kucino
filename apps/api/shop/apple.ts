import { z } from 'zod'
import { APP, PLANS, type Plan, PRODUCTS } from '../../../packages/contracts/shop.ts'
import { StoreError } from '../storage/errors.ts'
import type { Purchase } from './ledger.ts'
import { APPLE_ROOTS, forged, readSigned } from './signed.ts'

/** A time in milliseconds, as Apple writes them. */
const time = z.int().positive().max(8_000_000_000_000)
const id = z.string().regex(/^[0-9]{1,24}$/)
// Apple adds fields as it likes, so unknown ones pass. Only the ones below are believed.
const transaction = z.looseObject({
  bundleId: z.string().max(200),
  productId: z.string().max(200),
  transactionId: id,
  originalTransactionId: id,
  type: z.string().max(60),
  environment: z.string().max(40),
  signedDate: time,
  expiresDate: time.optional(),
  revocationDate: time.optional(),
  appAccountToken: z.uuid().optional(),
})
const renewal = z.looseObject({
  originalTransactionId: id,
  signedDate: time,
  gracePeriodExpiresDate: time.optional(),
})
const notice = z.looseObject({
  notificationType: z.string().min(1).max(60),
  notificationUUID: z.uuid(),
  version: z.literal('2.0'),
  signedDate: time,
  data: z
    .looseObject({
      bundleId: z.string().max(200),
      appAppleId: z.int().positive().optional(),
      environment: z.string().max(40),
      signedTransactionInfo: z.string().max(16_000).optional(),
      signedRenewalInfo: z.string().max(16_000).optional(),
    })
    .optional(),
})

export type AppleCheck = {
  now: number
  /** Apple's number of the app. Without it a live notification is told by the bundle id alone. */
  app?: number | null
  roots?: readonly string[]
}
export type AppleBought = Purchase & { receipt: string }

function planOf(product: string): Plan | null {
  return PLANS.find((one) => PRODUCTS[one] === product) ?? null
}
const other = () => new StoreError(403, 'shop_other_app')

/**
 * What one signed transaction says about a plan of ours. Refused: another app, another product,
 * anything that is no subscription, surroundings that are neither the live store nor its
 * sandbox (Xcode's own test store signs with its own key and never gets this far), and a
 * purchase that names nobody.
 */
export function readTransaction(text: string, check: AppleCheck): AppleBought {
  const { said } = readSigned(text, transaction, check.now, check.roots ?? APPLE_ROOTS)
  const plan = planOf(said.productId)
  if (said.bundleId !== APP || !plan || said.type !== 'Auto-Renewable Subscription') throw other()
  if (said.environment !== 'Production' && said.environment !== 'Sandbox') throw other()
  if (!said.appAccountToken || said.expiresDate === undefined) throw new StoreError(403, 'shop_other_person')
  return {
    store: 'apple',
    original: said.originalTransactionId,
    person: said.appAccountToken.toLowerCase(),
    plan,
    until: said.expiresDate,
    revoked: said.revocationDate !== undefined,
    sandbox: said.environment === 'Sandbox',
    seen: said.signedDate,
    receipt: said.transactionId,
  }
}

export type AppleNotice = {
  id: string
  kind: string
  /** Nothing when the notice is about something other than one subscription, such as Apple's test. */
  purchase: Purchase | null
}

/**
 * A notification of version 2 from Apple's server. The outside and each signed text inside are
 * checked on their own: a true envelope around a forged transaction is refused whole. What
 * happened is read from the transaction itself (until when, taken back or not), never from the
 * kind of notice, and it counts from the time Apple signed the notice.
 */
export function readNotice(text: string, check: AppleCheck): AppleNotice {
  const roots = check.roots ?? APPLE_ROOTS
  const { said } = readSigned(text, notice, check.now, roots, 64_000)
  const base = { id: said.notificationUUID, kind: said.notificationType }
  const { data } = said
  if (!data?.signedTransactionInfo) return { ...base, purchase: null }
  if (data.bundleId !== APP) throw other()
  if (data.environment === 'Production' && check.app && data.appAppleId !== check.app) throw other()
  const bought = readTransaction(data.signedTransactionInfo, check)
  if (bought.sandbox !== (data.environment !== 'Production')) throw forged()
  let until = bought.until
  if (data.signedRenewalInfo) {
    const more = readSigned(data.signedRenewalInfo, renewal, check.now, roots).said
    if (more.originalTransactionId !== bought.original) throw forged()
    // Apple is still trying to take the money, and asks that the person keeps the plan meanwhile.
    until = Math.max(until, more.gracePeriodExpiresDate ?? 0)
  }
  const { receipt: _, ...purchase } = bought
  return { ...base, purchase: { ...purchase, until, seen: said.signedDate } }
}
