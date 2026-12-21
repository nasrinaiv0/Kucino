export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n))
export function smooth(n: number) {
  const x = clamp(n)
  return x * x * (3 - 2 * x)
}
export function ramp(n: number, a: number, b: number) {
  return smooth((n - a) / (b - a))
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

export class Transition {
  #fraction = 0
  open = false
  get progress() {
    return this.#fraction
  }
  get state() {
    if (this.open) return this.#fraction >= 1 ? 'DECONSTRUCTED' : 'DECONSTRUCTING'
    return this.#fraction <= 0 ? 'ASSEMBLED' : 'REASSEMBLING'
  }
  get moving() {
    return this.open ? this.#fraction < 1 : this.#fraction > 0
  }
  target(open: boolean, reduced = false) {
    this.open = open
    if (reduced) this.#fraction = Number(open)
  }
  advance(ms: number) {
    this.#fraction = clamp(this.#fraction + ((this.open ? 1 : -1) * Math.max(0, ms)) / 1080)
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
