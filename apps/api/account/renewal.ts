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
/**
 * How long nobody waits for a project that is away. One renewal that fails says little: the
 * project may fail for that one person. Renewals of this many different sign-ins failing within
 * half a minute is taken for a project that is away for everybody.
 */
const AWAY = 10_000
const SEVERAL = 3
const TOGETHER = 30_000
const QUARTER = 15 * MINUTE
/**
 * Renewals of stay cookies this server does not know that the project refuses or brakes: ten in a
 * quarter of an hour from one caller, sixty in five minutes from everybody. People who share an
 * address (a school, an office, a phone network) share the ten, so a neighbour with dead cookies
 * can use them up; see `issued` for who does not depend on them.
 */
const FAILURES = 10
const UNKNOWN = 60
/** Renewals of one sign-in, and all renewals from one caller, in a quarter of an hour. An honest device renews once an hour. */
const OF_ONE = 6
const BY_CALLER = 60
/**
 * A sign-in whose renewal failed is not asked about again for ten seconds, and after a second
 * failure in a row not for as long as leaves it its six in a quarter of an hour: somebody alone
 * with a project that is away then does not use them up, and is renewed soon after it is back.
 */
const AGAIN = QUARTER / OF_ONE
const MOST = 20_000

/**
 * Renewing a sign-in that is running out. The project sees every renewal as coming from Kucino's
 * server, so its own limit on them is one for everybody: whoever could make this server ask without
 * end would keep real people from renewing. So it asks as seldom as it can, and counts the
 * renewals that go well too: somebody with an account of their own can have as many of those as
 * they send requests.
 */
export class Renewals {
  #auth: Auth
  #brake: Brake
  #now: () => number
  #running = new Map<string, { at: number; pair: Promise<Session | null> }>()
  #refused = new Map<string, number>()
  /** The stay cookies this server handed out itself, each with the sign-in it belongs to. */
  #known = new Map<string, string>()
  #awayUntil = -Infinity
  /** Sign-ins whose last renewal got no answer or a failure of the project's: when, and how long each waits. */
  #failures = new Map<string, { at: number; until: number }>()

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

  /** Remembers a failure of the project for one sign-in, and says whether several had one lately. */
  #failed(who: string) {
    const now = this.#now()
    const again = this.#failures.delete(who)
    this.#failures.set(who, { at: now, until: now + (again ? AGAIN : AWAY) })
    let lately = 0
    for (const [old, { at }] of this.#failures)
      if (now - at >= QUARTER || this.#failures.size > MOST) this.#failures.delete(old)
      else if (now - at < TOGETHER) lately++
    return lately >= SEVERAL
  }

  /**
   * A stay cookie handed out here, at a sign-in or a renewal. It has its own allowance, that of
   * its sign-in, and does not depend on what else came from its caller's address. Another server
   * does not know it, and there it is a stranger's until it was renewed once.
   */
  issued(refresh: string, signIn: string | null) {
    const name = this.#name(refresh)
    if (this.#known.size >= MOST)
      for (const old of [...this.#known.keys()].slice(0, MOST / 4)) this.#known.delete(old)
    this.#known.set(name, signIn ?? name)
  }

  /**
   * The new pair for a stay cookie, or nothing when it is no longer good. Throws "away" when that
   * cannot be found out just now: the project does not answer, or this sign-in or this caller has
   * had its share of renewals.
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
    const signIn = this.#known.get(name)
    // Counted before the answer is known, so that many at once cannot slip past.
    const counts: [string, string, number, number][] = signIn
      ? [['renewed', signIn, OF_ONE, QUARTER]]
      : [
          ['renewal refused', caller, FAILURES, QUARTER],
          ['renewal of a stranger', '', UNKNOWN, 5 * MINUTE],
        ]
    counts.push(['renewed by caller', caller, BY_CALLER, QUARTER])
    const who = signIn ?? name
    if (
      now < Math.max(this.#awayUntil, this.#failures.get(who)?.until ?? 0) ||
      counts.some((count) => this.#brake.full(...count))
    )
      return Promise.reject(away())
    for (const count of counts) this.#brake.take(...count)
    const back = (...kinds: string[]) => {
      for (const [kind, who] of counts) if (kinds.includes(kind)) this.#brake.back(kind, who)
    }
    const forget = () => {
      if (this.#running.get(name)?.pair === pair) this.#running.delete(name)
    }
    const pair = this.#auth.renew(refresh).then(
      (session) => {
        if (session === 'braked') {
          // The project refuses this one, to slow Kucino down or for a reason of its own. It stays
          // counted against whoever made it ask, and nobody else waits for it.
          forget()
          throw away()
        }
        if (!session) {
          this.#refuse(name, this.#now() + REFUSED)
          return null
        }
        // A stranger's cookie that was good after all: from another server, and known from now on.
        back('renewal refused', 'renewal of a stranger')
        this.#failures.delete(who)
        if (!signIn) this.#brake.take('renewed', name, OF_ONE, QUARTER)
        this.#known.delete(name)
        this.issued(session.refresh, signIn ?? name)
        return session
      },
      (error: unknown) => {
        // No answer, or a failure of the project's. It may be for this one person only, so it
        // stays counted against whoever made Kucino ask, like every other renewal, and only this
        // sign-in waits before it is asked about again. Several sign-ins it happens to at once:
        // then the project is away, and for a while nobody waits for it or is counted for asking.
        if (this.#failed(who)) this.#awayUntil = this.#now() + AWAY
        forget()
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
    this.#known.delete(name)
    this.#refuse(name, this.#now() + LEFT)
  }
}
