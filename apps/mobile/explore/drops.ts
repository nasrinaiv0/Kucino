/**
 * The outline of two drops of glass that flow into one pill, and of the way there. Pure sums:
 * flow.ts says where the drops are, and this says what they look like.
 */

export type Spot = { readonly x: number; readonly y: number }
/** How far apart the two marks stand in the finished pill, from centre to centre. */
export const APART = 50
/** The part of the way after which the drops reach for each other. */
const REACH = 0.16
/** The angle at which the first thread leaves a drop. At a right angle both sides are straight. */
const THREAD = 0.2
/** How far the sides of the neck curve in, as a share of the way to its middle. */
const WAIST = 0.62

const clamp = (value: number) => Math.min(1, Math.max(0, value))
/** Fast at first, so the lower drop is out of the way before it would run into the upper one. */
export const aside = (way: number) => 1 - (1 - clamp(way)) ** 2
/** How far the drops have become one: 0 while they are two, 1 when the sides are straight. */
export function joined(way: number) {
  const on = clamp((way - REACH) / (1 - REACH))
  return on * on * (3 - 2 * on)
}

const round = (value: number) => Math.round(value * 100) / 100
const at = ({ x, y }: Spot) => `${round(x)} ${round(y)}`
const ring = ({ x, y }: Spot, r: number) =>
  `M${at({ x: x - r, y })}A${r} ${r} 0 1 1 ${at({ x: x + r, y })}A${r} ${r} 0 1 1 ${at({ x: x - r, y })}Z`

/** The outline as an SVG path: two circles, or both and a neck as wide as `whole` asks for. */
export function outline(a: Spot, b: Spot, r: number, whole: number) {
  const far = Math.hypot(b.x - a.x, b.y - a.y)
  if (whole <= 0 || far < 1) return ring(a, r) + (far < 1 ? '' : ring(b, r))
  const along = Math.atan2(b.y - a.y, b.x - a.x)
  const open = THREAD + (Math.PI / 2 - THREAD) * clamp(whole)
  /** A point on a drop, `turn` away from the line between the two centres. */
  const edge = (drop: Spot, turn: number) => ({
    x: drop.x + r * Math.cos(turn),
    y: drop.y + r * Math.sin(turn),
  })
  const from = [edge(a, along + open), edge(a, along - open)] as const
  const to = [edge(b, along + Math.PI - open), edge(b, along + Math.PI + open)] as const
  // Each side leaves its drop along the drop's own edge, and never crosses the other side.
  const gap = far - 2 * r * Math.cos(open)
  const pull = Math.max(0, Math.min(gap / 2, WAIST * r * Math.tan(open)))
  const lead = (point: Spot, turn: number) => ({
    x: point.x + pull * Math.cos(turn),
    y: point.y + pull * Math.sin(turn),
  })
  const quarter = Math.PI / 2
  return [
    `M${at(from[1])}`,
    `C${at(lead(from[1], along - open + quarter))} ${at(lead(to[1], along + Math.PI + open - quarter))} ${at(to[1])}`,
    `A${r} ${r} 0 1 1 ${at(to[0])}`,
    `C${at(lead(to[0], along + Math.PI - open + quarter))} ${at(lead(from[0], along + open - quarter))} ${at(from[0])}`,
    `A${r} ${r} 0 1 1 ${at(from[1])}Z`,
  ].join('')
}

/** The outline of the field: a pill that lies in the row, as long as there is room for it. */
export function capsule(from: number, to: number, r: number) {
  const [a, b] = [round(from + r), round(Math.max(to, from + 2 * r) - r)]
  return `M${a} 0H${b}A${r} ${r} 0 0 1 ${b} ${2 * r}H${a}A${r} ${r} 0 0 1 ${a} 0Z`
}
