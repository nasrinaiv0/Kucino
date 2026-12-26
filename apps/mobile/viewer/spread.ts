import { Vector3 } from 'three'
import type { Binding } from '../../../packages/contracts/scene.ts'
import { flightShare, landed, type Plan, partShare, retreatShare, schedule } from './choreo.ts'
import { between, easeInOut, easeOut, settle } from './curves.ts'
import { depart, type Fact } from './depart.ts'
import { blankPose, type Figure, inspect, type Part, type Pose, seen, unseen } from './figure.ts'
import { type Flight, fly } from './flight.ts'
import { clamp, mix } from './motion.ts'
import type { Shown } from './shown.ts'
import type { layout, Rect } from './space.ts'
import type { Studio } from './studio.ts'

/** A raw ingredient: its place on the page, and when its model was ready to be shown. */
export type Item = { figure: Figure; index: number; slot: number; born: number }
/** What one frame is drawn with. The stage keeps one and refills it. */
export type Shot = {
  w: number
  h: number
  ratio: number
  /** The time of this frame, to compare with when a model was ready. */
  at: number
  /** For people who asked for less motion. */
  still: boolean
  /** How much of its place an ingredient fills, and the one that is chosen. */
  plain: number
  chosen: number
  selected: number
  /** Shadows thin out over this many pixels before the edge of the picture. */
  fade: number
}
type Laid = ReturnType<typeof layout>

/** The camera rises this many degrees to look down on what is laid out. */
const TILT = 6
const LOWEST = 12
const HIGHEST = 84
/** It also draws back a little as the first pieces lift, to make room for them. */
const PULL_BACK = 0.045
const PULL_MS = 260
/** The emptied dish is lifted aside over a low arc, as a share of the view's height. */
const ASIDE_ARC = 0.035
/** How far a piece is picked up before it leaves, and spreads if it has nowhere to go, in dish radii. */
const LIFT = 0.2
const SPREAD = 0.16
/** Ingredients may rise this far over their path: a share of the view, and never more than this. */
const ARC_ROOM = 0.16
const ARC_MOST = 44
/** In flight a piece is nearer the lens: a little larger, and in front of everything at rest. */
const NEARER = 0.1
const ABOVE = 900
/** A model that was not ready for its flight grows into its place instead of appearing. */
const ARRIVE_MS = 260
const SMALLEST = 0.002
/** A number from 0 to 1 that differs from one ingredient to the next, and never changes. */
const lot = (index: number) => (index * 0.618034) % 1

/** Added to the angle the person chose, never put in its place: their own turning always counts. */
export const tilted = (pitch: number, progress: number) =>
  clamp(pitch + TILT * easeInOut(progress), LOWEST, HIGHEST)

/** Puts the dish, its cooked parts and the raw ingredients where they are at any moment. */
export class Spread {
  plan: Plan = schedule({ parts: [], slots: [] })
  /** Whether a model is still growing into its place, and how far the dish has moved aside. */
  arriving = false
  aside = 0
  readonly #dish: Figure
  readonly #parts: readonly Part[]
  readonly #facts: readonly Fact[]
  readonly #bindings: readonly Binding[]
  readonly #view: Studio
  readonly #shown: Shown
  readonly #reject: (index: number) => void
  #laid: Laid
  /** For each place on the page, the cooked part its ingredient comes out of, or -1. */
  #slotPart: number[] = []
  /** For each cooked part, the first place on the page it feeds, or -1. */
  readonly #partSlot: Int16Array
  /** Where the middle of each cooked part is on screen now: across, then down. */
  readonly #origins: Float32Array
  /** Places whose names have been called for since the dish last opened. */
  #cued = new Uint8Array(0)
  // Kept from frame to frame, so that drawing one makes nothing new.
  readonly #main = blankPose()
  readonly #small = blankPose()
  readonly #pose = blankPose()
  readonly #raw = blankPose()
  readonly #flight: Flight = { x: 0, y: 0, grow: 0, lift: 0, turn: 0, bank: 0, weight: 0 }
  readonly #spot = new Vector3()
  readonly #drift = new Vector3()

  constructor(
    dish: Figure,
    parts: readonly Part[],
    facts: readonly Fact[],
    bindings: readonly Binding[],
    view: Studio,
    shown: Shown,
    laid: Laid,
    reject: (index: number) => void,
  ) {
    this.#dish = dish
    this.#parts = parts
    this.#facts = facts
    this.#bindings = bindings
    this.#view = view
    this.#shown = shown
    this.#reject = reject
    this.#laid = laid
    this.#partSlot = new Int16Array(parts.length)
    this.#origins = new Float32Array(parts.length * 2)
    this.lay(laid, [])
  }
  /** A new page or size: works out again when everything moves. Its length can differ. */
  lay(laid: Laid, items: readonly Item[]) {
    const { slots } = laid
    this.#laid = laid
    this.#slotPart = slots.map(({ index }) => {
      const names = this.#bindings[index]?.cookedNodes ?? []
      return this.#parts.findIndex(({ node }) => names.includes(node.name))
    })
    this.#partSlot.fill(-1)
    for (const [slot, part] of this.#slotPart.entries())
      if (part >= 0 && this.#partSlot[part] === -1) this.#partSlot[part] = slot
    this.plan = schedule({ parts: this.#facts, slots: this.#slotPart })
    this.#cued = new Uint8Array(slots.length)
    for (const item of items) item.slot = slots.findIndex((slot) => slot.index === item.index)
    return this.plan
  }
  /** Where the dish stands: filling the view, drawn back a little, then set aside small. */
  stand(frame: Rect, yaw: number, pitch: number, fill: number, clock: number, h: number) {
    const main = this.#dish.pose(frame, yaw, pitch, fill, this.#main)
    const small = this.#dish.pose(this.#laid.plate, yaw, pitch, 0.94, this.#small)
    const aside = easeInOut(retreatShare(this.plan, clock))
    const back = 1 - PULL_BACK * easeOut(between(clock, 0, PULL_MS))
    const pose = this.#pose
    pose.x = mix(main.x, small.x, aside)
    pose.y = mix(main.y, small.y, aside) - h * ASIDE_ARC * 4 * aside * (1 - aside)
    pose.scale = mix(main.scale * back, small.scale, aside)
    pose.yaw = yaw
    pose.pitch = pitch
    pose.base = main.base
    pose.bounds.copy(main.bounds)
    this.aside = aside
    return pose
  }
  /**
   * Takes the cooked food out of the dish. Authored nodes move about their own centers:
   * no accumulated transforms, unbounded physics or inferred changes to the published recipe.
   */
  empty(pose: Pose, clock: number, h: number) {
    const { slots } = this.#laid
    const { mid, radius } = this.#dish
    const { yaw, pitch } = pose
    const room = Math.min(h * ARC_ROOM, ARC_MOST)
    const spot = this.#spot
    const drift = this.#drift
    for (let i = 0; i < this.#parts.length; i++) {
      const part = this.#parts[i]
      const fact = this.#facts[i]
      if (!part || !fact) continue
      const share = partShare(this.plan, i, clock)
      const lifted = fact.kind === 'lift'
      drift.set(0, lifted ? radius * LIFT * easeOut(share) : 0, 0)
      // Where its middle is on screen. Its ingredient sets off from exactly there.
      spot.copy(part.center).sub(mid).add(drift)
      seen(spot, yaw, pitch).multiplyScalar(pose.scale)
      const x = pose.x + spot.x
      const y = pose.y - spot.y
      this.#origins[i * 2] = x
      this.#origins[i * 2 + 1] = y
      const slot = this.#partSlot[i] ?? -1
      const place = lifted ? slots[slot] : undefined
      if (place) {
        // It is carried along the first of its ingredient's path, and becomes it on the way.
        const { model, index } = place
        const flown = flightShare(this.plan, slot, clock)
        const toX = model.x + model.w / 2
        const toY = model.y + model.h / 2
        const flight = fly(this.#flight, flown, x, y, toX, toY, room, lot(index))
        spot.set(flight.x - x, y - flight.y, 0).divideScalar(pose.scale)
        drift.add(unseen(spot, yaw, pitch))
      } else if (lifted) {
        // Nothing on this page comes out of it: it is lifted clear, a little outwards.
        const out = SPREAD * easeOut(share)
        drift.x += (part.center.x - mid.x) * out
        drift.z += (part.center.z - mid.z) * out
      }
      depart(part, fact, share, drift)
    }
  }
  /** Sets every raw ingredient on its way from the dish to its place, or back. */
  serve(pose: Pose, clock: number, shot: Shot, items: readonly Item[]) {
    const { w, h, ratio } = shot
    const { slots, rails } = this.#laid
    const { yaw, pitch } = pose
    const shown = this.#shown
    const room = Math.min(h * ARC_ROOM, ARC_MOST)
    const apart = clock >= this.plan.span
    this.arriving = false
    for (const item of items) {
      const { index, figure } = item
      const slot = slots[item.slot]
      const share = flightShare(this.plan, item.slot, clock)
      if (!slot || slot.index !== index || share <= 0) {
        figure.pivot.visible = false
        continue
      }
      const part = this.#slotPart[item.slot] ?? -1
      const fill = shot.selected === index ? shot.chosen : shot.plain
      const raw = figure.pose(slot.model, yaw, pitch, fill, this.#raw)
      const fromX = this.#origins[part * 2] ?? pose.x
      const fromY = this.#origins[part * 2 + 1] ?? pose.y
      const flight = fly(this.#flight, share, fromX, fromY, raw.x, raw.y, room, lot(index))
      const arrived = shot.still ? 1 : between(shot.at - item.born, 0, ARRIVE_MS)
      if (arrived < 1) this.arriving = true
      const size = flight.grow * settle(arrived)
      if (size < SMALLEST) {
        figure.pivot.visible = false
        continue
      }
      raw.x = flight.x
      raw.y = flight.y
      raw.scale *= size * (1 + NEARER * flight.lift)
      // Each piece turns once in flight and lands square, so the labelled view is exact.
      raw.yaw += flight.turn
      figure.pivot.visible = true
      const box = figure.apply(raw, w, h, flight.bank)
      figure.pivot.position.z = flight.lift * ABOVE
      const rect = inspect(box, w, h, shown.spare())
      const settled = apart && arrived === 1
      if (settled && shown.hidden(slot.model, box, rect, slots, rails)) {
        figure.pivot.visible = false
        this.#reject(index)
        continue
      }
      shown.keep(box, rect, settled ? index : -1)
      if (figure.ground) figure.ground.lay(flight.weight, w * ratio, h * ratio, shot.fade)
      else this.#view.contact(shown.count - 1, rect, pitch, flight.weight * 0.72)
    }
  }
  /** Calls for the name of each ingredient once, when it has landed. */
  cue(clock: number, call: (index: number) => void) {
    const { slots } = this.#laid
    for (let slot = 0; slot < slots.length; slot++) {
      if (this.#cued[slot] || !landed(this.plan, slot, clock)) continue
      this.#cued[slot] = 1
      const place = slots[slot]
      if (place) call(place.index)
    }
  }
  /** Names leave at once, before the food does. They are called for again as it lands. */
  hush() {
    this.#cued.fill(0)
  }
}
