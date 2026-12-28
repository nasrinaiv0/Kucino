import type { IncomingMessage } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { body } from '../http.ts'
import { StoreError } from '../storage/errors.ts'
import type { Auth } from './auth.ts'
import type { Brake } from './brake.ts'
import { address } from './project.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
export const email = z
  .string()
  .max(254)
  .transform((text) => text.trim().toLowerCase())
  .pipe(address)
const asking = z.strictObject({ email })
/** One caller's dealings with one address. Only that caller is ever told about them. */
export const both = (caller: string, address: string) => `${caller}\0${address}`
const noMail = () => new StoreError(503, 'mail_unavailable')

/** Asking for a code. Only made when accounts are switched on. */
export class Asking {
  #auth: Auth
  #brake: Brake
  #pace: number
  #now: () => number
  /** The project took no request of Kucino's the last time it was tried: that holds for every address. */
  #shut = false
  #tried = -Infinity
  /** The one sending that finds out whether the project takes requests again. */
  #probe: Promise<unknown> | null = null
  /** When a code last went out, to whatever address. */
  #good = -Infinity

  constructor(auth: Auth, brake: Brake, pace: number, now: () => number) {
    this.#auth = auth
    this.#brake = brake
    this.#pace = pace
    this.#now = now
  }

  /**
   * Sends a code. The answer, and the time it takes, are the same for an address that has an
   * account, for one that has none and for the owner's: nothing here looks at which it is.
   *
   * "Too soon" is said only for what this caller did itself. That others asked for the same
   * address is never said: then nothing is sent, and the answer is the same as when it was.
   *
   * One address gets a mail a minute and twenty an hour, whoever asks. Beside those, ten an hour
   * are kept for callers who have not asked for this address this hour: otherwise four places
   * asking in turn would use up the twenty, and the owner of the address would be told "sent"
   * all hour with no mail coming.
   *
   * "No mail just now" is said in two cases, and in neither does it tell of an address.
   * The project takes nothing from Kucino (`shut`): everybody is told so, for a minute without the
   * project being asked again, whatever the address.
   * Sending failed at the project (`failed`): that may be about the one address, so it is said for
   * that sending only. The next address is tried all the same, and one that was tried within the
   * minute, and so cannot be tried again, is answered as its own last try ended, unless a code
   * went out to anybody since: then the failure is over as far as anybody knows.
   */
  async code(req: IncomingMessage, caller: string): Promise<void> {
    const asked = await body(req, asking)
    const until = performance.now() + this.#pace
    const mine = both(caller, asked.email)
    const first = !this.#brake.full('ask', mine, 1, HOUR)
    this.#brake.take('ask by caller', caller, 10, HOUR)
    this.#brake.take('ask again', mine, 1, MINUTE)
    this.#brake.take('ask', mine, 5, HOUR)
    const failed = await Promise.race([this.#send(asked.email, first), sleep(this.#pace).then(() => null)])
    // Not answered by then: the code may still be on its way, and the page says so anyhow.
    await sleep(Math.max(0, until - performance.now()))
    if (failed) throw failed
  }

  /** What to say went wrong, or nothing: sent, or kept back without a word. */
  async #send(to: string, first: boolean): Promise<unknown> {
    // Somebody is finding out this moment whether the project takes requests again: that answer is waited for.
    for (let seen: unknown; this.#shut && this.#probe !== seen; ) {
      seen = this.#probe
      await seen
    }
    const now = this.#now()
    if (this.#shut && now - this.#tried < MINUTE) return noMail()
    const spent = this.#brake.full('ask at address', to, 20, HOUR)
    const spare = first && !this.#brake.full('first ask at address', to, 10, HOUR)
    if (this.#brake.full('ask again at address', to, 1, MINUTE) || (spent && !spare)) {
      if (this.#shut) return noMail()
      const failed = this.#brake.last('no mail at address', to)
      return failed !== null && now - failed < MINUTE && failed > this.#good ? noMail() : null
    }
    this.#brake.take('ask again at address', to, 1, MINUTE)
    if (spent) this.#brake.take('first ask at address', to, 10, HOUR)
    else this.#brake.take('ask at address', to, 20, HOUR)
    this.#tried = now
    const sent = this.#auth.send(to).then((how) => {
      this.#shut = how === 'shut'
      this.#brake.forget('no mail at address', to)
      if (how === 'sent') this.#good = this.#now()
      // Remembered for the minute in which this address is not tried again.
      else if (how === 'failed') this.#brake.take('no mail at address', to, 1, MINUTE)
      return how === 'sent' ? null : noMail()
    })
    if (this.#shut) this.#probe = sent
    return sent
  }
}
