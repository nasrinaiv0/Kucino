/**
 * What the plan page can show. It only draws: the store, the server and the days are asked elsewhere.
 * The text of a price is the store's own and is never made, counted with or guessed here.
 */
export type Offer = {
  plan: 'monthly' | 'yearly'
  price: string
  period: 'month' | 'year'
  title: string
}
export type Trouble = 'unavailable' | 'unverified' | 'nothing' | 'busy' | 'refused' | 'taken'
export type View =
  | { at: 'loading' }
  | { at: 'ready'; offers: readonly [Offer, ...Offer[]]; why?: Trouble }
  | { at: 'buying'; offers: readonly [Offer, ...Offer[]] }
  /** Bought, and somebody else still has to say yes, or the way of paying is a slow one. */
  | { at: 'waiting' }
  /** The store did not answer or offers nothing here: no price, so nothing to buy either. */
  | { at: 'away' }
  /** On the web nothing is sold. */
  | { at: 'web' }

export type Plans = {
  view: () => View
  watch: (changed: () => void) => () => void
  /** Leads to signing in first where nobody is signed in, and comes back here. */
  buy: (plan: Offer['plan']) => void
  restore: () => void
  again: () => void
}
