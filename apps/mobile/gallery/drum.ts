/** Geometry and motion for photos arranged around a cylinder. No DOM here. */
export type Motion = { position: number; velocity: number }

/** Signed distance, in photos, from the front to `index`, taking the shorter way round. */
export function offset(index: number, position: number, total: number) {
  const around = (((index - position) % total) + total) % total
  return around > total / 2 ? around - total : around
}

// Beyond this angle a photo faces away and would only overlap the ones in front.
const HIDDEN = 100

export function place(distance: number, step: number) {
  const angle = distance * step
  const away = Math.abs(angle)
  return {
    angle,
    opacity: Math.round(Math.max(0, 1 - away / 90) * 100) / 100,
    hidden: away >= HIDDEN - 10,
  }
}

const CARRY = 0.18
const REACH = 3
// A quarter of the way to the next photo is a deliberate drag.
const COMMIT = 0.25

/** The photo to rest on after a release, in the same unbounded units as `position`. */
export function settle(position: number, velocity: number, from: number) {
  const travel = position + velocity * CARRY - from
  const steps = Math.floor(Math.abs(travel) + 1 - COMMIT)
  return from + Math.sign(travel) * Math.min(REACH, steps)
}

const STIFFNESS = 300
const DAMPING = 30
const SLICE = 1 / 240

export function spring({ position, velocity }: Motion, target: number, seconds: number): Motion {
  // Small fixed slices keep the integration stable, and a long pause is capped.
  for (let left = Math.min(seconds, 0.064); left > 0; left -= SLICE) {
    const dt = Math.min(SLICE, left)
    velocity += (STIFFNESS * (target - position) - DAMPING * velocity) * dt
    position += velocity * dt
  }
  return { position, velocity }
}
