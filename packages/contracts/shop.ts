import { z } from 'zod'

/**
 * Buying a plan in the phone app: what the page and the app say to each other on the channel
 * `shop`, and what the page then asks of the server. Both ends check everything against this.
 * No price is written anywhere here: the text of a price comes from the store, at that moment.
 */
export const PLANS = ['monthly', 'yearly'] as const
export const plan = z.enum(PLANS)
export type Plan = z.infer<typeof plan>

/** The app's own name in both stores (apps/native/store.json). */
export const APP = 'com.nasrinai.kucino'
/** Apple: one group `premium` with these two. Google: one subscription `premium`, base plans by plan name. */
export const GROUP = 'premium'
export const PRODUCTS: Readonly<Record<Plan, string>> = {
  monthly: `${APP}.premium.monthly`,
  yearly: `${APP}.premium.yearly`,
}

/** Apple's signed transaction is a few thousand letters, Google's token a few hundred. */
const PROOF = 16_000
const TOKEN = 2000
const letters = /^[A-Za-z0-9._-]+$/
/** What the app wants back in `finish`: Apple's number of the transaction. */
export const receipt = z.string().regex(/^[0-9]{1,24}$/)

/** Page to phone. */
export const order = z.discriminatedUnion('do', [
  z.strictObject({ do: z.literal('plans') }),
  // The person goes to Apple as `appAccountToken` and to Google as the obfuscated account id.
  z.strictObject({ do: z.literal('buy'), plan, person: z.uuid() }),
  z.strictObject({ do: z.literal('restore') }),
  z.strictObject({ do: z.literal('manage') }),
  // Only after the server has accepted. Until then the store keeps offering the purchase again.
  z.strictObject({ do: z.literal('finish'), id: receipt }),
])
export type Order = z.infer<typeof order>

export const offer = z.strictObject({
  plan,
  /** The store's own text for this person's country, such as it shows in its own sheet. */
  price: z.string().trim().min(1).max(40),
  period: z.enum(['month', 'year']),
  title: z.string().trim().min(1).max(80),
})
export type Offer = z.infer<typeof offer>

export const bought = z.discriminatedUnion('store', [
  z.strictObject({ store: z.literal('apple'), proof: z.string().min(100).max(PROOF).regex(letters) }),
  /**
   * The plan is what the person pressed, where the phone knows it. Google Play does not tell the
   * phone the plan of a purchase it finds later, and the server takes the plan from Google anyway.
   */
  z.strictObject({
    store: z.literal('google'),
    proof: z.string().min(20).max(TOKEN).regex(letters),
    plan: plan.optional(),
  }),
])
export type Bought = z.infer<typeof bought>

/** Why the app could not do it. Short words, never the store's own text. */
export const FAILURES = ['unavailable', 'unverified', 'nothing', 'busy', 'refused'] as const
export const failure = z.enum(FAILURES)
export type Failure = z.infer<typeof failure>

/** Phone to page. */
export const news = z.union([
  // Empty when the store answered and offers nothing here. The page then shows no price and no button.
  z.strictObject({ plans: z.array(offer).max(PLANS.length) }),
  z.strictObject({ bought }),
  // Asked, and somebody else still has to say yes (a parent, or a slow way of paying).
  z.strictObject({ waiting: z.literal(true) }),
  z.strictObject({ cancelled: z.literal(true) }),
  z.strictObject({ failed: failure }),
])
export type News = z.infer<typeof news>

/** `POST /v1/shop/accept`: the page hands the proof to the server. The person is the one signed in. */
export const accepting = bought
/** What the server found. Times are in milliseconds. */
export const accepted = z.strictObject({
  plan,
  until: z.int().positive(),
  /** For `{do:'finish'}`. Google needs none: the server tells Google itself. */
  finish: receipt.nullable(),
  /** Bought in a store's test surroundings, by somebody marked as a tester. */
  test: z.boolean(),
})
export type Accepted = z.infer<typeof accepted>

/** The codes the server answers with when it does not accept. */
export const REFUSALS = [
  'shop_unavailable',
  'shop_forged',
  'shop_other_app',
  'shop_other_person',
  'shop_taken',
  'shop_expired',
  'shop_revoked',
  'shop_sandbox',
  'shop_waiting',
] as const
export type Refusal = (typeof REFUSALS)[number]
