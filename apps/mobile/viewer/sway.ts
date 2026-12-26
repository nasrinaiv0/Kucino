import { clamp, mix } from './motion.ts'

// How a dish reacts to being moved. Liquid in a bowl swings like a pendulum whose pace
// depends on the bowl's width; pieces of food follow it, each a little early or late.
const GRAVITY = 9.81
const STEP = 1 / 240
/** Fingers arrive in uneven steps, so speed is averaged over about two frames. */
const STEADY = 0.028
const HARDEST_PUSH = 2.4 * GRAVITY
/** After a slow frame the food moves on by this much at most, in milliseconds. */
const LONGEST = 50
const STEEPEST = 0.42
const STILL = { slope: 0.0022, speed: 0.022 } as const

export type Nature = {
  /** Swings per second, in radians, and how quickly they die away. */
  pace: number
  drag: number
  /** Share of a push that the contents feel. Rice on a plate barely moves. */
  gain: number
  /** How freely the contents stay level while the dish tips: 1 for water, near 0 for rice. */
  free: number
}
export const NATURES = {
  soup: { pace: 10.2, drag: 0.16, gain: 0.18, free: 0.9 },
  /** Broth full of noodles and pieces: it follows the bowl late, and settles soon. */
  stew: { pace: 11, drag: 0.34, gain: 0.07, free: 0.42 },
  dry: { pace: 19, drag: 0.3, gain: 0.045, free: 0.12 },
} as const satisfies Record<string, Nature>

export type Motion = {
  /** Place across the screen, in metres of the dish. */
  x: number
  yaw: number
  /** How far past a normal swipe the dish has been pulled: -1 to 1. */
  tip: number
}
type Swing = { x: number; z: number; vx: number; vz: number; pace: number; drag: number }
const radians = Math.PI / 180
const turned = (from: number, to: number) => ((to - from + 540) % 360) - 180

export class Sway {
  /** Rise per metre towards the right and towards the viewer, for each part. */
  readonly parts: readonly Swing[]
  /** Roll of the whole dish, and how far its contents lag behind a turn. In radians. */
  lean = 0
  twist = 0
  /** Radians per second. Fast turns push liquid up the wall. */
  spin = 0
  #nature: Nature
  #leaning = 0
  #twisting = 0
  #speed = 0
  #last: Motion | null = null
  constructor(nature: Nature, count: number) {
    this.#nature = nature
    this.parts = Array.from({ length: count }, (_, i) => {
      // The first part is the liquid itself. Others spread out evenly around its pace.
      const lot = i ? (i * 0.618034) % 1 : 0.5
      return {
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        pace: nature.pace * (0.86 + 0.28 * lot),
        drag: nature.drag * (i ? 1.5 : 1),
      }
    })
  }
  get moving() {
    return (
      this.lean !== 0 || this.twist !== 0 || this.spin !== 0 || this.parts.some((p) => p.x !== 0 || p.z !== 0)
    )
  }
  /** Forgets where the dish was, so the next reading starts from there without a jolt. */
  release() {
    this.#last = null
    this.#speed = 0
  }
  advance(ms: number, now: Motion) {
    const last = this.#last
    this.#last = now
    if (!last || ms <= 0) return
    // Speeds use the time that really passed, or a slow phone would seem to throw the dish.
    const passed = ms / 1000
    const time = Math.min(ms, LONGEST) / 1000
    const share = 1 - Math.exp(-passed / STEADY)
    const speed = mix(this.#speed, (now.x - last.x) / passed, share)
    const spin = mix(this.spin, (turned(last.yaw, now.yaw) * radians) / passed, share)
    const push = clamp((speed - this.#speed) / passed, -HARDEST_PUSH, HARDEST_PUSH)
    const whirl = clamp((spin - this.spin) / passed, -90, 90)
    this.#speed = speed
    this.spin = spin
    for (let left = time; left > 1e-6; left -= STEP) this.#step(Math.min(STEP, left), push, whirl, now.tip)
    this.#rest()
  }
  #step(time: number, push: number, whirl: number, tip: number) {
    const { gain, free } = this.#nature
    // The side left behind dips, by the push itself and by how far the dish is pulled.
    const lean = clamp((push / GRAVITY) * 0.09, -0.12, 0.12) + tip * 0.27
    this.#leaning += ((lean - this.lean) * 110 - this.#leaning * 13) * time
    this.lean += this.#leaning * time
    this.#twisting += (-this.twist * 26 - this.#twisting * 7.5 - whirl * free * 0.8) * time
    this.twist = clamp(this.twist + this.#twisting * time, -0.5, 0.5)
    const level = -Math.tan(this.lean) * free - (push / GRAVITY) * gain
    const stir = (-whirl / 90) * gain
    for (const part of this.parts) {
      const stiff = part.pace ** 2
      const drag = 2 * part.drag * part.pace
      part.vx += ((level - part.x) * stiff - part.vx * drag) * time
      part.vz += ((stir - part.z) * stiff - part.vz * drag) * time
      part.x = clamp(part.x + part.vx * time, -STEEPEST, STEEPEST)
      part.z = clamp(part.z + part.vz * time, -STEEPEST, STEEPEST)
    }
  }
  /** Once nobody could see it move, everything returns to exactly where it was made. */
  #rest() {
    if (Math.abs(this.spin) < 0.02) this.spin = 0
    if (Math.abs(this.lean) + Math.abs(this.twist) > 0.003) return
    if (Math.abs(this.#leaning) + Math.abs(this.#twisting) + Math.abs(this.#speed) > 0.02) return
    if (this.parts.some((p) => Math.hypot(p.x, p.z) > STILL.slope || Math.hypot(p.vx, p.vz) > STILL.speed))
      return
    this.calm()
  }
  calm() {
    this.lean = this.twist = this.spin = 0
    this.#leaning = this.#twisting = 0
    for (const part of this.parts) part.x = part.z = part.vx = part.vz = 0
  }
  /** How high the liquid stands above its level at the edge, in metres. */
  rise(radius: number) {
    const liquid = this.parts[0]
    if (!liquid) return 0
    return Math.hypot(liquid.x, liquid.z) * radius + (this.spin * radius) ** 2 / (4 * GRAVITY)
  }
}
