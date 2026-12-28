/** A frame that took longer than this was late, one below the other came in time. In milliseconds. */
const LATE = 25
const TIMELY = 19
const FAR = 60
/** So many late frames in a row are no accident, however late. One alone may be a page that was busy. */
const LATE_RUN = 3
/** So many timely ones, and a little more is tried again. */
const TIMELY_RUN = 45
const LESS = 0.8
const MORE = 0.1
const LEAST = 0.54

/**
 * How sharp the moving picture is drawn, as a share of the resting one, so that it keeps up with
 * the finger. Each change makes the browser lay out new memory for the picture, which is itself felt
 * as a hitch, so what a phone has shown it can do is kept from one dish to the next, and a step up
 * that did not hold is tried again only after twice the wait.
 */
export class Effort {
  #share = 1
  #late = 0
  #timely = 0
  #wait = TIMELY_RUN
  #climbed = false
  get share() {
    return this.#share
  }
  seen(ms: number) {
    this.#late = ms > LATE ? this.#late + 1 : 0
    this.#timely = ms < TIMELY ? this.#timely + 1 : 0
    if (this.#late >= LATE_RUN) {
      this.#late = 0
      if (this.#climbed) this.#wait *= 2
      this.#climbed = false
      // A phone that is far behind goes all the way at once: each step would be three more late frames.
      this.#share = ms > FAR ? LEAST : Math.max(LEAST, this.#share * LESS)
    }
    if (this.#timely < this.#wait) return
    this.#timely = 0
    if (this.#share >= 1) return
    this.#climbed = true
    this.#share = Math.min(1, this.#share + MORE)
  }
}
/** One for the whole visit. */
export const effort = new Effort()
