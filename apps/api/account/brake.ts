import { createHash, randomBytes } from 'node:crypto'
import { StoreError } from '../storage/errors.ts'

/**
 * Kucino's own brake on asking for codes and on guessing them, beside the project's. It counts
 * in this server's memory, so several servers each count for themselves: it slows a guesser
 * down, and the project's own limits are what holds in the end.
 *
 * What it remembers of an address is a hash made with a key that is thrown away with the server.
 */
export class Brake {
  #seen = new Map<string, number[]>()
  #salt = randomBytes(16)
  #now: () => number
  constructor(now: () => number = Date.now) {
    this.#now = now
  }
  #name(kind: string, who: string) {
    return createHash('sha256').update(this.#salt).update(`${kind}\0${who}`).digest('base64url')
  }
  /** Counts one more, or refuses when there were `most` within `window` already. */
  take(kind: string, who: string, most: number, window: number) {
    const now = this.#now()
    const name = this.#name(kind, who)
    const times = (this.#seen.get(name) ?? []).filter((at) => now - at < window)
    if (times.length >= most) throw new StoreError(429, 'too_soon')
    // Full of names: the oldest go first. Far beyond what one server meets in its life.
    if (this.#seen.size >= 20000)
      for (const old of [...this.#seen.keys()].slice(0, 5000)) this.#seen.delete(old)
    this.#seen.delete(name)
    this.#seen.set(name, [...times, now])
  }
  /** When this was last counted, if it is remembered. */
  last(kind: string, who: string) {
    return this.#seen.get(this.#name(kind, who))?.at(-1) ?? null
  }
  forget(kind: string, who: string) {
    this.#seen.delete(this.#name(kind, who))
  }
}
