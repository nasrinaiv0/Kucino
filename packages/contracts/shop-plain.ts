/**
 * Buying a plan, as the page needs it: names, types, and two readers that need no library, so
 * that none comes into the app for them. The rules themselves are in shop.ts, which the server
 * reads with, and a test holds the two to the same answers (tests/unit/shop-plain.test.ts).
 */
export const PLANS = ['monthly', 'yearly'] as const
export type Plan = (typeof PLANS)[number]
export const PERIODS = ['month', 'year'] as const
/** Why the app could not do it. Short words, never the store's own text. */
export const FAILURES = ['unavailable', 'unverified', 'nothing', 'busy', 'refused'] as const
export type Failure = (typeof FAILURES)[number]
/** The codes the server answers with when it does not accept. */
export const REFUSALS = [
  ...(['shop_unavailable', 'shop_forged', 'shop_other_app', 'shop_other_person', 'shop_taken'] as const),
  ...(['shop_expired', 'shop_revoked', 'shop_sandbox', 'shop_waiting'] as const),
]
export type Refusal = (typeof REFUSALS)[number]

/** Apple's signed transaction is a few thousand letters, Google's token a few hundred. */
export const PROOF = {
  apple: { least: 100, most: 16_000 },
  google: { least: 20, most: 2000 },
} as const
export const LETTERS = /^[A-Za-z0-9._-]+$/
/** Apple's number of a transaction. */
export const RECEIPT = /^[0-9]{1,24}$/
/** The most letters of the store's own words. */
export const WORDS = { price: 40, title: 80 } as const

export type Order =
  | { do: 'plans' }
  | { do: 'buy'; plan: Plan; person: string }
  | { do: 'restore' }
  | { do: 'manage' }
  | { do: 'finish'; id: string }
export type Offer = { plan: Plan; price: string; period: (typeof PERIODS)[number]; title: string }
export type Bought = { store: 'apple'; proof: string } | { store: 'google'; proof: string; plan?: Plan }
export type News =
  { plans: Offer[] } | { bought: Bought } | { waiting: true } | { cancelled: true } | { failed: Failure }
export type Accepted = { plan: Plan; until: number; finish: string | null; test: boolean }

type Fields = Record<string, unknown>
/** The fields of an object that has no others than these. */
function only(said: unknown, ...names: string[]): Fields | null {
  if (typeof said !== 'object' || said === null || Array.isArray(said)) return null
  const fields = Object.fromEntries(Object.entries(said))
  return Object.keys(fields).every((name) => names.includes(name)) ? fields : null
}
const among = <T extends string>(all: readonly T[], value: unknown) => all.find((one) => one === value)
function words(value: unknown, most: number) {
  const text = typeof value === 'string' ? value.trim() : ''
  return text && text.length <= most ? text : null
}
function readOffer(said: unknown): Offer | null {
  const kept = only(said, 'plan', 'price', 'period', 'title')
  if (!kept) return null
  const [plan, period] = [among(PLANS, kept.plan), among(PERIODS, kept.period)]
  const [price, title] = [words(kept.price, WORDS.price), words(kept.title, WORDS.title)]
  return plan && period && price && title ? { plan, price, period, title } : null
}
function readBought(said: unknown): Bought | null {
  const kept = only(said, 'store', 'proof', 'plan')
  const store = among(['apple', 'google'], kept?.store)
  if (!kept || !store || typeof kept.proof !== 'string') return null
  const { least, most } = PROOF[store]
  const { proof } = kept
  if (proof.length < least || proof.length > most || !LETTERS.test(proof)) return null
  if (store === 'apple') return 'plan' in kept ? null : { store, proof }
  if (kept.plan === undefined) return { store, proof }
  const plan = among(PLANS, kept.plan)
  return plan ? { store, proof, plan } : null
}
/** What the phone app said, or nothing where it is not as agreed. */
export function readNews(said: unknown): News | null {
  const kept = only(said, 'plans', 'bought', 'waiting', 'cancelled', 'failed')
  if (!kept || Object.keys(kept).length !== 1) return null
  if (Array.isArray(kept.plans)) {
    const plans = kept.plans.map(readOffer).filter((one) => one !== null)
    return plans.length === kept.plans.length && plans.length <= PLANS.length ? { plans } : null
  }
  if (kept.waiting === true) return { waiting: true }
  if (kept.cancelled === true) return { cancelled: true }
  const failed = among(FAILURES, kept.failed)
  if (failed) return { failed }
  const bought = readBought(kept.bought)
  return bought && { bought }
}
/** What the server found, or nothing where it is not as agreed. */
export function readAccepted(said: unknown): Accepted | null {
  const kept = only(said, 'plan', 'until', 'finish', 'test')
  const plan = among(PLANS, kept?.plan)
  if (!kept || !plan || typeof kept.test !== 'boolean') return null
  const { until, finish, test } = kept
  if (typeof until !== 'number' || !Number.isSafeInteger(until) || until <= 0) return null
  if (finish === null) return { plan, until, finish, test }
  return typeof finish === 'string' && RECEIPT.test(finish) ? { plan, until, finish, test } : null
}
