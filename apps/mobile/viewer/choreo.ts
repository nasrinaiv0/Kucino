import { clamp } from './motion.ts'

// When each thing moves as a dish comes apart. Everything is a time on one clock, in
// milliseconds, so running the clock backwards puts the dish together again in the
// opposite order: the base lands first and the garnish last.

/** How a cooked part leaves: picked up, drawn back on the plate, or sinking in its bowl. */
export type Leaving = 'lift' | 'recede' | 'drain'
export type Cast = {
  /** Every cooked part, with how high its middle sits in the dish. */
  parts: readonly { height: number; kind: Leaving }[]
  /** For each ingredient on this page, the cooked part it comes out of, or -1. */
  slots: readonly number[]
}
export type Plan = {
  /** When each cooked part starts to leave, and how long it takes. */
  partStart: Float32Array
  partSpan: Float32Array
  /** When each ingredient sets off for its place. */
  slotStart: Float32Array
  /** When the emptying dish starts to move aside. */
  retreat: number
  /** When the last ingredient is in its place. After this, things only settle. */
  settled: number
  /** How long all of it takes. */
  span: number
}

/** How long a piece of food takes to leave. What it stood in goes more slowly. */
export const PART_MS = 260
const LEAVE_MS: Record<Leaving, number> = { lift: PART_MS, recede: 340, drain: 420 }
/** How long an ingredient takes to reach its place. */
export const FLIGHT_MS = 540
/** The share of its flight after which an ingredient is in place. The rest is settling. */
export const LAND = 0.78
/** How long a name takes to arrive. The motion never ends before the last one has. */
export const LABEL_MS = 170
export const RETREAT_MS = 520
/** Between one part and the next. Dishes with many parts close this up to stay short. */
const PART_GAP = 50
const PART_SPREAD = 250
/** A cooked piece is already rising when its raw ingredient appears in it. */
const HANDOVER = 70
/** Between two ingredients that come out of the same part. */
const SHARED_GAP = 65
const SHARED_SPREAD = 200
/** The dish waits for the first pieces to clear it, but not for all of them. */
const RETREAT_AFTER = 110
const RETREAT_LATEST = 300
const RANK: Record<Leaving, number> = { lift: 0, recede: 1, drain: 2 }

export function schedule(cast: Cast): Plan {
  const { parts, slots } = cast
  // Highest first. What the food stands in goes after it: a sauce, then the stock.
  const order = parts
    .map((part, index) => ({ ...part, index }))
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.height - a.height || a.index - b.index)
  const gap = Math.min(PART_GAP, PART_SPREAD / Math.max(1, parts.length - 1))
  const partStart = new Float32Array(parts.length)
  const partSpan = new Float32Array(parts.length)
  let end = 0
  for (const [rank, { index, kind }] of order.entries()) {
    partStart[index] = rank * gap
    partSpan[index] = LEAVE_MS[kind]
    end = Math.max(end, rank * gap + LEAVE_MS[kind])
  }
  const last = Math.max(0, parts.length - 1) * gap

  const slotStart = new Float32Array(slots.length)
  const sharing = new Map<number, number>()
  for (const part of slots) sharing.set(part, (sharing.get(part) ?? 0) + 1)
  const taken = new Map<number, number>()
  let settled = 0
  for (const [slot, part] of slots.entries()) {
    const earlier = taken.get(part) ?? 0
    taken.set(part, earlier + 1)
    const between = Math.min(SHARED_GAP, SHARED_SPREAD / Math.max(1, (sharing.get(part) ?? 1) - 1))
    const start = (partStart[part] ?? 0) + HANDOVER + earlier * between
    slotStart[slot] = start
    settled = Math.max(settled, start + LAND * FLIGHT_MS)
    end = Math.max(end, start + Math.max(FLIGHT_MS, LAND * FLIGHT_MS + LABEL_MS))
  }
  const retreat = Math.min(RETREAT_LATEST, last * 0.5 + RETREAT_AFTER)
  const span = Math.ceil(Math.max(end, retreat + RETREAT_MS))
  return { partStart, partSpan, slotStart, retreat, settled: Math.max(settled, retreat + RETREAT_MS), span }
}

/** How far a cooked part has left, from 0 to 1. */
export const partShare = (plan: Plan, part: number, clock: number) =>
  clamp((clock - (plan.partStart[part] ?? 0)) / (plan.partSpan[part] ?? PART_MS))
/** How far an ingredient is through its flight, from 0 to 1. */
export const flightShare = (plan: Plan, slot: number, clock: number) =>
  clamp((clock - (plan.slotStart[slot] ?? 0)) / FLIGHT_MS)
/** Whether an ingredient is in its place, so that its name may appear. */
export const landed = (plan: Plan, slot: number, clock: number) =>
  clock >= (plan.slotStart[slot] ?? 0) + LAND * FLIGHT_MS
export const retreatShare = (plan: Plan, clock: number) => clamp((clock - plan.retreat) / RETREAT_MS)
