/**
 * Springs as SwiftUI describes them: how long one swing would take, in seconds, and how much of it
 * is held back (1 never swings past). They can be sent somewhere else at any moment.
 */
export type Spring = { at: number; speed: number; to: number }
export type Feel = readonly [response: number, damping: number]
/** Short enough for the hardest spring, whatever the screen does. */
const STEP = 1 / 240

export const still = (at = 0): Spring => ({ at, speed: 0, to: at })

export function advance(spring: Spring, [response, damping]: Feel, time: number) {
  const pace = (2 * Math.PI) / response
  const steps = Math.max(1, Math.ceil(time / STEP))
  const step = time / steps
  for (let index = 0; index < steps; index++) {
    spring.speed += pace * (pace * (spring.to - spring.at) - 2 * damping * spring.speed) * step
    spring.at += spring.speed * step
  }
}
