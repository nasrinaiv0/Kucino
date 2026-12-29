import { z } from 'zod'
import { APP, GROUP, PLANS, type Plan } from '../../../packages/contracts/shop.ts'
import { StoreError } from '../storage/errors.ts'
import type { Purchase } from './ledger.ts'

/**
 * Google's side of a purchase. Nothing from the phone is believed but the token: the server asks
 * Google what the token is worth, for our app, and Google's answer is the truth at that moment.
 */
export type Play = {
  /** `purchases.subscriptionsv2.get` for our package. Nothing when Google does not know the token. */
  subscription(token: string): Promise<unknown | null>
  /** `purchases.subscriptions.acknowledge`. Google refunds a purchase nobody acknowledges in three days. */
  acknowledge(token: string): Promise<void>
}

const moment = z.iso.datetime({ offset: true }).max(40)
// Written from the names in Google's reference for SubscriptionPurchaseV2. Unknown fields pass.
const answer = z.looseObject({
  subscriptionState: z.string().max(80),
  acknowledgementState: z.string().max(80).optional(),
  linkedPurchaseToken: z.string().max(2000).optional(),
  externalAccountIdentifiers: z
    .looseObject({ obfuscatedExternalAccountId: z.string().max(64).optional() })
    .optional(),
  // There for a purchase by one of the licence testers named in Play Console.
  testPurchase: z.looseObject({}).optional(),
  lineItems: z
    .array(
      z.looseObject({
        productId: z.string().max(200),
        expiryTime: moment.optional(),
        offerDetails: z.looseObject({ basePlanId: z.string().max(80).optional() }).optional(),
      }),
    )
    .max(8),
})
/** Paid for and usable. A cancelled plan stays so until the time it was paid for has passed. */
const OPEN = [
  'SUBSCRIPTION_STATE_ACTIVE',
  'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
  'SUBSCRIPTION_STATE_CANCELED',
]
const WAITING = 'SUBSCRIPTION_STATE_PENDING'

export type PlayBought = Purchase & { acknowledged: boolean }

/** What Google's answer about one token says about a plan of ours, asked at `now`. */
export function readPlay(body: unknown, token: string, now: number): PlayBought {
  const said = answer.safeParse(body)
  if (!said.success) throw new StoreError(503, 'shop_unavailable')
  const { data } = said
  if (data.subscriptionState === WAITING) throw new StoreError(409, 'shop_waiting')
  const [line, ...more] = data.lineItems.filter((one) => one.productId === GROUP)
  const plan = PLANS.find((one): one is Plan => one === line?.offerDetails?.basePlanId)
  if (!line || more.length || !plan) throw new StoreError(403, 'shop_other_app')
  const person = z.uuid().safeParse(data.externalAccountIdentifiers?.obfuscatedExternalAccountId)
  if (!person.success) throw new StoreError(403, 'shop_other_person')
  const until = line.expiryTime ? Date.parse(line.expiryTime) : 0
  // Run out by itself is "expired". Ended by Google before its time (a refund) is "taken back".
  const ranOut = data.subscriptionState === 'SUBSCRIPTION_STATE_EXPIRED' && until <= now
  return {
    store: 'google',
    original: token,
    person: person.data.toLowerCase(),
    plan,
    until,
    revoked: !OPEN.includes(data.subscriptionState) && !ranOut,
    sandbox: data.testPurchase !== undefined,
    seen: now,
    replaces: data.linkedPurchaseToken,
    acknowledged: data.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
  }
}

const pushed = z.looseObject({
  message: z.looseObject({
    data: z
      .string()
      .max(8000)
      .regex(/^[A-Za-z0-9+/_-]+=*$/),
  }),
})
const told = z.looseObject({
  packageName: z.string().max(200),
  subscriptionNotification: z.looseObject({ purchaseToken: z.string().min(20).max(2000) }).optional(),
  voidedPurchaseNotification: z.looseObject({ purchaseToken: z.string().min(20).max(2000) }).optional(),
})

/**
 * The token a real-time notification is about, or nothing (Google's test message, a one-time
 * product). The notice itself decides nothing: it only says "ask again about this token".
 */
export function readPush(body: unknown): string | null {
  const outer = pushed.safeParse(body)
  if (!outer.success) throw new StoreError(400, 'invalid_request')
  let inner: unknown
  try {
    inner = JSON.parse(Buffer.from(outer.data.message.data, 'base64').toString('utf8'))
  } catch {
    throw new StoreError(400, 'invalid_request')
  }
  const said = told.safeParse(inner)
  if (!said.success) throw new StoreError(400, 'invalid_request')
  if (said.data.packageName !== APP) throw new StoreError(403, 'shop_other_app')
  const about = said.data.subscriptionNotification ?? said.data.voidedPurchaseNotification
  return about?.purchaseToken ?? null
}
