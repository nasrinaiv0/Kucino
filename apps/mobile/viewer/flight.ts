import { LAND } from './choreo.ts'
import { between, bezier, carry, settle } from './curves.ts'

// The path of one ingredient from the dish to its place. It is lifted straight up, carried
// over in an arc and set down from above, turning as it goes and settling like a thing
// with weight. Everything here is a plain number, so any moment can be asked for at once.

export type Flight = {
  /** Where it is, in the same units and directions as the two ends given. */
  x: number
  y: number
  /** Its size, as a share of full size. A little over 1 for a moment as it settles. */
  grow: number
  /** How far it is off the table, from 0 to 1 at the top of its arc. */
  lift: number
  /** Degrees still to turn before it sits square. */
  turn: number
  /** Roll into the direction of travel, in radians. */
  bank: number
  /** How much of its shadow has reached the table, from 0 to 1. */
  weight: number
}

/** It leaves and arrives steeply: how high the arc pulls at each end, as shares of its height. */
const RISE = 1.15
const DROP = 0.75
/** How far across the arc already is at the top of its rise, and still has to go as it drops. */
const LEAN_OUT = 0.12
const LEAN_IN = 0.25
/** Arc height for each pixel travelled, and the least a short hop gets. */
const ARC_PER_PIXEL = 0.26
const LEAST_ARC = 10
/** Degrees turned in flight: at least this, and up to this much more from piece to piece. */
const TURN = 105
const TURN_MORE = 70
/** It is lifted before it starts to turn, and is still swinging square as it lands. */
const TURNS_FROM = 0.2
const BANK = 0.2
/** It has no size at the very start, while the cooked piece is still whole. */
const GROWS_FROM = 0.06

/**
 * Writes the flight at `share` of its length into `out`, and returns it. Heights grow
 * downwards, as on a screen. `room` is the most it may rise above the higher end, and
 * `lot` is a number from 0 to 1 that makes one piece differ from the next.
 */
export function fly(
  out: Flight,
  share: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  room: number,
  lot: number,
): Flight {
  const way = carry(share / LAND)
  const arc = Math.min(room, Math.max(LEAST_ARC, Math.hypot(toX - fromX, toY - fromY) * ARC_PER_PIXEL))
  // Both pulls stay under the room given, measured from the higher of the two ends.
  const top = Math.min(fromY, toY) - arc
  const across = toX - fromX
  out.x = bezier(fromX, fromX + across * LEAN_OUT, toX - across * LEAN_IN, toX, way)
  out.y = bezier(fromY, Math.max(top, fromY - arc * RISE), Math.max(top, toY - arc * DROP), toY, way)
  // Highest half way, and exactly on the table at both ends.
  out.lift = 4 * way * (1 - way)
  const side = toX === fromX ? (lot < 0.5 ? -1 : 1) : Math.sign(toX - fromX)
  out.turn = side * (TURN + TURN_MORE * lot) * (1 - settle(between(share, TURNS_FROM, 1)))
  out.bank = out.lift ? -side * BANK * out.lift : 0
  out.grow = settle(between(share, GROWS_FROM, 1))
  out.weight = way * way
  return out
}
