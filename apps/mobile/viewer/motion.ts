export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n))
export function smooth(n: number) {
  const x = clamp(n)
  return x * x * (3 - 2 * x)
}
export function ramp(n: number, a: number, b: number) {
  return smooth((n - a) / (b - a))
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** How quickly a change of mind turns the motion round, in milliseconds. */
const TURN_ROUND = 90
/** Going back together is a little quicker than coming apart. */
const RETURN_PACE = 1.15
/** And quicker still through the end of the motion, where things have landed and only settle. */
const HURRY = 2.6

/**
 * The clock that a dish comes apart by. Everything shown is worked out from where this
 * clock stands, so stopping or reversing it anywhere can never make anything jump.
 */
export class Transition {
  #clock = 0
  #span = 1000
  /** Milliseconds of clock for each millisecond that passes. Below zero on the way back. */
  #pace = 0
  /**
   * The clock time after which nothing travels any more. A return hurries down to it, so
   * that a tap is answered by movement and not by a pause.
   */
  settled = Number.POSITIVE_INFINITY
  open = false
  /** Milliseconds since the dish was whole. */
  get clock() {
    return this.#clock
  }
  get progress() {
    return this.#clock / this.#span
  }
  get state() {
    if (this.open) return this.#clock >= this.#span ? 'DECONSTRUCTED' : 'DECONSTRUCTING'
    return this.#clock <= 0 ? 'ASSEMBLED' : 'REASSEMBLING'
  }
  get moving() {
    return this.open ? this.#clock < this.#span : this.#clock > 0
  }
  /** Sets how long the whole motion is, keeping the share of it already done. */
  fit(span: number) {
    if (!(span > 0) || span === this.#span) return
    this.#clock *= span / this.#span
    this.#span = span
  }
  target(open: boolean, reduced = false) {
    const resting = !this.moving
    this.open = open
    if (reduced) {
      this.#clock = open ? this.#span : 0
      this.#pace = 0
      // From rest it sets off at once. In mid-flight it keeps its pace and is turned round.
    } else if (resting) this.#pace = this.#goal
  }
  get #goal() {
    if (this.open) return 1
    return this.#clock > this.settled ? -RETURN_PACE * HURRY : -RETURN_PACE
  }
  advance(ms: number) {
    const time = Math.max(0, ms)
    const goal = this.#goal
    // The pace eases towards its goal. This is that easing summed exactly over the time.
    const left = Math.exp(-time / TURN_ROUND)
    const moved = goal * time + (this.#pace - goal) * TURN_ROUND * (1 - left)
    this.#pace = goal + (this.#pace - goal) * left
    this.#clock = clamp(this.#clock + moved, 0, this.#span)
    if (!this.moving) this.#pace = 0
  }
}

export class PointerIntent {
  #origin = new Map<number, { x: number; y: number; time: number }>()
  #moved = false
  start(id: number, x: number, y: number, time: number) {
    this.#moved = this.#origin.size > 0
    this.#origin.set(id, { x, y, time })
  }
  move(id: number, x: number, y: number) {
    const from = this.#origin.get(id)
    if (from && Math.hypot(x - from.x, y - from.y) > 6) this.#moved = true
  }
  get moved() {
    return this.#moved
  }
  end(id: number, x: number, y: number, time: number) {
    this.move(id, x, y)
    const from = this.#origin.get(id)
    this.#origin.delete(id)
    return !!from && !this.#moved && time - from.time < 480
  }
  cancel() {
    this.#origin.clear()
    this.#moved = true
  }
}
