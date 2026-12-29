/**
 * How often something happened within the running minute, by name. Counted in this server's
 * memory, and every minute begins empty: a brake on floods, not a record of anybody.
 */
export class Minute {
  #start = 0
  #seen = new Map<string, number>()
  #now: () => number
  constructor(now: () => number = Date.now) {
    this.#now = now
  }
  #turn() {
    const now = this.#now()
    // Far more names than one server meets in a minute: begin again rather than grow without end.
    if (now - this.#start < 60_000 && this.#seen.size < 100_000) return
    this.#start = now
    this.#seen.clear()
  }
  /** How often so far, counting nothing. */
  so(name: string) {
    this.#turn()
    return this.#seen.get(name) ?? 0
  }
  /** One more, and how many that makes. */
  add(name: string) {
    const next = this.so(name) + 1
    this.#seen.set(name, next)
    return next
  }
}
