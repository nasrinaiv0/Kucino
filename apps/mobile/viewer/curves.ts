import { clamp } from './motion.ts'

// The few shapes every movement in the viewer is made from. Each takes a share of the
// way from 0 to 1, starts at exactly 0 and ends at exactly 1.

/** Let go: slow away, quick at the end. */
export const easeIn = (n: number) => clamp(n) ** 3
/** Set down: quick away, gentle arrival. */
export const easeOut = (n: number) => 1 - (1 - clamp(n)) ** 3
/** A heavy thing moved aside: slow to start and slow to stop. */
export function easeInOut(n: number) {
  const x = clamp(n)
  return x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2
}
/** A light thing in the hand: picked up, carried and set down, never rushed in between. */
export function carry(n: number) {
  const x = clamp(n)
  return x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2
}
/** The share of the way from `a` to `b` that `n` has covered. */
export const between = (n: number, a: number, b: number) => clamp((n - a) / (b - a))

/** How fast a settle dies away, and how many swings it would make if it never did. */
const DAMPING = 5.2
const SWING = 2 * Math.PI * 0.85
/**
 * A soft spring let go from rest: it gathers pace, passes its resting place once by a few
 * hundredths, and comes back. The last factor brings it to rest exactly at the end.
 */
export function settle(n: number) {
  const x = clamp(n)
  const swing = Math.cos(SWING * x) + (DAMPING / SWING) * Math.sin(SWING * x)
  return 1 - Math.exp(-DAMPING * x) * swing * (1 - x * x * x)
}

/** A curve from `a` to `d`, pulled towards `b` on the way out and `c` on the way in. */
export function bezier(a: number, b: number, c: number, d: number, t: number) {
  const s = 1 - t
  return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d
}
