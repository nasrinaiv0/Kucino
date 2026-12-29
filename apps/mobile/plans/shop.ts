import {
  type Accepted,
  type Bought,
  type Failure,
  news,
  type Offer,
  type Order,
  type Plan,
  REFUSALS,
  type Refusal,
} from '../../../packages/contracts/shop.ts'

/**
 * Buying a plan, as the plan page sees it: one state at a time and nothing about how it looks.
 * This file is fetched when the plan page opens (`await import('./plans/shop.ts')`), so the code
 * the app reads before its first page does not grow. `wire.ts` connects it to the phone app.
 *
 * No price is known here. `offers` carry the store's own text, and without an answer from the
 * store there are none: the page then shows no price and no way to buy, only "Try again".
 */
export type ShopState =
  /** A browser, or an app without a shop: plans are bought in the phone app. */
  | { kind: 'absent' }
  | { kind: 'closed' }
  | { kind: 'asking' }
  /** The store did not answer, or offers nothing here. */
  | { kind: 'silent' }
  | { kind: 'offers'; offers: Offer[] }
  /** The store's own sheet is up. */
  | { kind: 'buying'; plan: Plan; offers: Offer[] }
  /** Asked for, and somebody else still has to say yes. Nothing is owned yet. */
  | { kind: 'waiting'; offers: Offer[] }
  | { kind: 'restoring'; offers: Offer[] }
  /** The store said yes and the server is looking at the proof. */
  | { kind: 'checking'; offers: Offer[] }
  | { kind: 'owned'; plan: Plan; until: number; test: boolean }
  /** `again` says whether the same proof can be brought once more without the store. */
  | { kind: 'refused'; why: Why; again: boolean; offers: Offer[] }
export type Why = Refusal | Failure | 'sign_in' | 'away'

export type Wire = {
  send(order: Order): void
  /** Calls back with whatever the app says, unchecked. Returns how to stop. */
  listen(hear: (said: unknown) => void): () => void
}
export type Needs = {
  /** Nothing outside the phone apps. */
  wire: Wire | null
  /** Hands a proof to the server. Throws something with a `code` and a `status` when refused. */
  accept(proof: Bought): Promise<Accepted>
  /** Calls back when the store has kept silent for too long. Returns how to call that off. */
  patience(giveUp: () => void): () => void
}
const refusals: readonly string[] = REFUSALS
const isRefusal = (code: unknown): code is Refusal => typeof code === 'string' && refusals.includes(code)

function why(error: unknown): Why {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
  const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : null
  if (status === 401) return 'sign_in'
  return isRefusal(code) && code !== 'shop_unavailable' ? code : 'away'
}

export class Shop {
  #needs: Needs
  #state: ShopState
  #watchers = new Set<(state: ShopState) => void>()
  #stop: (() => void) | null = null
  #calm: (() => void) | null = null
  /** The proof the server has not answered for yet. It is never thrown away unanswered. */
  #proof: Bought | null = null
  #busy = false

  constructor(needs: Needs) {
    this.#needs = needs
    this.#state = { kind: needs.wire ? 'closed' : 'absent' }
    // From the first moment: a purchase approved elsewhere can arrive without anybody pressing "buy".
    this.#stop = needs.wire?.listen((said) => this.#hear(said)) ?? null
  }

  get state() {
    return this.#state
  }
  watch(watcher: (state: ShopState) => void) {
    this.#watchers.add(watcher)
    return () => void this.#watchers.delete(watcher)
  }
  #set(state: ShopState) {
    this.#calm?.()
    this.#calm = null
    this.#state = state
    for (const watcher of this.#watchers) watcher(state)
  }
  get #offers(): Offer[] {
    return 'offers' in this.#state ? this.#state.offers : []
  }

  /** Asks the store what it offers. Also what "Try again" does. */
  plans() {
    const { wire, patience } = this.#needs
    if (!wire || this.#state.kind === 'owned' || this.#busy) return
    this.#set({ kind: 'asking' })
    this.#calm = patience(() => this.#set({ kind: 'silent' }))
    wire.send({ do: 'plans' })
  }
  /** `person` is the id of whoever is signed in. Without one the page asks to sign in first. */
  buy(plan: Plan, person: string) {
    const from = this.#state
    if ((from.kind !== 'offers' && from.kind !== 'refused') || !from.offers.some((one) => one.plan === plan))
      return
    this.#set({ kind: 'buying', plan, offers: from.offers })
    this.#needs.wire?.send({ do: 'buy', plan, person })
  }
  restore() {
    const from = this.#state.kind
    if (!this.#needs.wire || from === 'buying' || from === 'checking' || from === 'restoring') return
    this.#set({ kind: 'restoring', offers: this.#offers })
    this.#needs.wire.send({ do: 'restore' })
  }
  /** The store's own page for changing or ending a plan. */
  manage() {
    this.#needs.wire?.send({ do: 'manage' })
  }
  /** After "the server did not answer": the same proof once more. */
  again() {
    if (this.#state.kind === 'refused' && this.#state.again && this.#proof) void this.#bring(this.#proof)
  }
  close() {
    this.#calm?.()
    this.#stop?.()
    this.#watchers.clear()
  }

  #hear(said: unknown) {
    const read = news.safeParse(said)
    if (!read.success) return
    const heard = read.data
    const offers = this.#offers
    if ('bought' in heard) return void this.#bring(heard.bought)
    if (this.#state.kind === 'owned' || this.#busy) return
    if ('plans' in heard) {
      const each = heard.plans.filter(
        (one, at) => heard.plans.findIndex((other) => other.plan === one.plan) === at,
      )
      return this.#set(each.length ? { kind: 'offers', offers: each } : { kind: 'silent' })
    }
    if ('waiting' in heard) return this.#set({ kind: 'waiting', offers })
    if ('cancelled' in heard)
      return this.#set(offers.length ? { kind: 'offers', offers } : { kind: 'closed' })
    if (this.#state.kind === 'asking') return this.#set({ kind: 'silent' })
    this.#set({ kind: 'refused', why: heard.failed, again: false, offers })
  }

  async #bring(proof: Bought) {
    // One at a time. The store sends an unfinished purchase again at the next start anyway.
    if (this.#busy) return
    this.#busy = true
    this.#proof = proof
    const offers = this.#offers
    this.#set({ kind: 'checking', offers })
    try {
      const { plan, until, finish, test } = await this.#needs.accept(proof)
      this.#proof = null
      this.#busy = false
      this.#set({ kind: 'owned', plan, until, test })
      // Only now. Until the server has said yes, the store goes on offering the purchase to us.
      if (finish) this.#needs.wire?.send({ do: 'finish', id: finish })
    } catch (error) {
      this.#busy = false
      const reason = why(error)
      this.#set({ kind: 'refused', why: reason, again: reason === 'away' || reason === 'sign_in', offers })
    }
  }
}
