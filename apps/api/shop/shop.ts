import type { Accepted, Bought } from '../../../packages/contracts/shop.ts'
import { StoreError } from '../storage/errors.ts'
import { readNotice, readTransaction } from './apple.ts'
import { type Play, readPlay, readPush } from './google.ts'
import type { Ledger, Outcome, Purchase } from './ledger.ts'

export type ShopOptions = {
  /** Apple's number of the app, for live notifications. */
  app?: number | null
  /** Only the tests name other roots than Apple's. */
  roots?: readonly string[]
  /** Told whose plan may have changed, so that nothing remembered about it is used again. */
  changed?: (person: string) => void
}
/** What a notification led to. `ignored`: true, but nothing of ours to write. */
export type Noted = Outcome | 'ignored'

/**
 * Turns a proof of purchase into a plan for one signed-in person, and keeps it true afterwards
 * from what the stores tell the server. It believes Apple's signature and Google's own answer,
 * and nothing the phone or the page says besides.
 */
export class Shop {
  #ledger: Ledger
  #play: Play | null
  #options: ShopOptions

  constructor(ledger: Ledger, play: Play | null, options: ShopOptions = {}) {
    this.#ledger = ledger
    this.#play = play
    this.#options = options
  }

  /** Whether a purchase from a live store was ever accepted here. */
  proven() {
    return this.#ledger.proven()
  }

  async #keep(bought: Purchase): Promise<Outcome> {
    const outcome = await this.#ledger.keep(bought)
    if (outcome !== 'taken' && outcome !== 'nobody') this.#options.changed?.(bought.person)
    return outcome
  }

  async #grant(person: string, bought: Purchase, finish: string | null, now: number): Promise<Accepted> {
    if (bought.person !== person) throw new StoreError(403, 'shop_other_person')
    // A purchase from a store's test surroundings is written for nobody but a tester.
    if (bought.sandbox && !(await this.#ledger.tester(person))) throw new StoreError(403, 'shop_sandbox')
    const outcome = await this.#keep(bought)
    if (outcome === 'taken') throw new StoreError(409, 'shop_taken')
    // The account went while its owner was buying. There is nobody to write it for.
    if (outcome === 'nobody') throw new StoreError(403, 'shop_other_person')
    // Something newer is known already, such as a refund. That counts, not this older proof.
    const row =
      outcome === 'stale' ? ((await this.#ledger.find(bought.store, bought.original)) ?? bought) : bought
    if (row.revoked) throw new StoreError(410, 'shop_revoked')
    if (row.until <= now) throw new StoreError(410, 'shop_expired')
    return { plan: row.plan, until: row.until, finish, test: row.sandbox }
  }

  /** The page brings what the phone got from its store, for the person who is signed in. */
  async accept(person: string, proof: Bought, now: number): Promise<Accepted> {
    if (proof.store === 'apple') {
      const { receipt, ...bought } = readTransaction(proof.proof, { now, roots: this.#options.roots })
      return this.#grant(person, bought, receipt, now)
    }
    if (!this.#play) throw new StoreError(404, 'shop_unavailable')
    const answer = await this.#play.subscription(proof.proof)
    if (answer === null) throw new StoreError(400, 'shop_forged')
    const { acknowledged, ...bought } = readPlay(answer, proof.proof, now)
    const accepted = await this.#grant(person, bought, null, now)
    // Only now, with the plan written: Google takes this as "the person has what they paid for".
    if (!acknowledged) await this.#play.acknowledge(proof.proof)
    return accepted
  }

  /** Apple's server says that something happened to a subscription: renewed, refunded, ended. */
  async apple(signedPayload: string, now: number): Promise<Noted> {
    const { purchase } = readNotice(signedPayload, {
      now,
      app: this.#options.app,
      roots: this.#options.roots,
    })
    if (!purchase) return 'ignored'
    if (purchase.sandbox && !(await this.#ledger.tester(purchase.person))) return 'ignored'
    return this.#keep(purchase)
  }

  /**
   * Google says "look again at this token". Only a token that a signed-in person once brought
   * is looked at, so a stranger who posts here cannot make the server ask Google anything.
   */
  async google(body: unknown, now: number): Promise<Noted> {
    const token = readPush(body)
    if (!token || !this.#play) return 'ignored'
    const known = await this.#ledger.find('google', token)
    if (!known) return 'ignored'
    const answer = await this.#play.subscription(token)
    // Google no longer knows it: it opens nothing from now on.
    if (answer === null) return this.#keep({ ...known, revoked: true, seen: now })
    try {
      const { acknowledged: _, ...bought } = readPlay(answer, token, now)
      return await this.#keep(bought)
    } catch (error) {
      if (error instanceof StoreError && error.status !== 503) return 'ignored'
      throw error
    }
  }
}
