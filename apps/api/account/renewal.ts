import { createHash } from 'node:crypto'
import type { Auth, Session } from './auth.ts'
import type { Brake } from './brake.ts'
import { away } from './wire.ts'

const MINUTE = 60_000
/** One renewal serves every request that shows the same stay cookie within this time. */
const SHARED = 30_000
/** How long a stay cookie the project refused is not asked about again. */
const REFUSED = 10 * MINUTE
/** How long a stay cookie stays refused here after its device signed out. */
const LEFT = 24 * 60 * MINUTE
/** How long nobody waits for a project that just failed to answer. */
const AWAY = 10_000
/** Renewals the project refuses, per caller. Whoever has a real stay cookie never meets this. */
const FAILURES = 10
const MOST = 20_000

/**
 * Renewing a sign-in that is running out. The project sees every renewal as coming from Kucino's
 * server, so its own limit on them is one for everybody: whoever could make this server ask without
 * end would keep real people from renewing. So it asks as seldom as it can.
 */
export class Renewals {
  #auth: Auth
  #brake: Brake
  #now: () => number
  #running = new Map<string, { at: number; pair: Promise<Session | null> }>()
  #refused = new Map<string, number>()
  #awayUntil = -Infinity

  constructor(auth: Auth, brake: Brake, now: () => number) {
    this.#auth = auth
    this.#brake = brake
    this.#now = now
  }
  // Only what cannot be turned back into the cookie is remembered.
  #name(refresh: string) {
    return createHash('sha256').update(refresh).digest('base64url')
  }
  #refuse(name: string, until: number) {
    const now = this.#now()
    if (this.#refused.size >= MOST) {
      for (const [old, end] of this.#refused) if (end <= now) this.#refused.delete(old)
      // Still full of names: the oldest go first. Far beyond what one server meets in its life.
      for (const old of [...this.#refused.keys()].slice(0, this.#refused.size - MOST * 0.75))
        this.#refused.delete(old)
    }
    this.#refused.set(name, Math.max(until, this.#refused.get(name) ?? 0))
  }

  /**
   * The new pair for a stay cookie, or nothing when it is no longer good. Throws "away" when that
   * cannot be found out just now: the project does not answer, or this caller showed too many
   * stay cookies that were good for nothing.
   *
   * One renewal for all requests that come with the same old pair, also those a moment later:
   * each gets the same new pair, and none finds the old one used up.
   */
  pair(refresh: string, caller: string): Promise<Session | null> {
    const now = this.#now()
    const name = this.#name(refresh)
    for (const [old, { at }] of this.#running) if (now - at > SHARED) this.#running.delete(old)
    const running = this.#running.get(name)
    if (running) return running.pair
    if ((this.#refused.get(name) ?? 0) > now) return Promise.resolve(null)
    if (now < this.#awayUntil || this.#brake.full('renewal refused', caller, FAILURES, 15 * MINUTE))
      return Promise.reject(away())
    // Counted before the answer is known, so that many at once cannot slip past, and taken back
    // unless the project said no.
    this.#brake.take('renewal refused', caller, FAILURES, 15 * MINUTE)
    const pair = this.#auth.renew(refresh).then(
      (session) => {
        if (session) this.#brake.back('renewal refused', caller)
        else this.#refuse(name, this.#now() + REFUSED)
        return session
      },
      (error: unknown) => {
        this.#brake.back('renewal refused', caller)
        this.#awayUntil = this.#now() + AWAY
        if (this.#running.get(name)?.pair === pair) this.#running.delete(name)
        throw error
      },
    )
    this.#running.set(name, { at: now, pair })
    // Whoever waits for it hears of the failure. Nobody waiting must not bring the server down.
    pair.catch(() => null)
    return pair
  }

  /** The device of this stay cookie signed out: it is not renewed here again, remembered pair or not. */
  end(refresh: string) {
    const name = this.#name(refresh)
    this.#running.delete(name)
    this.#refuse(name, this.#now() + LEFT)
  }
}
