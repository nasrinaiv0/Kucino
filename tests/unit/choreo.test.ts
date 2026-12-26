import assert from 'node:assert/strict'
import test from 'node:test'
import {
  type Cast,
  FLIGHT_MS,
  flightShare,
  LABEL_MS,
  LAND,
  landed,
  PART_MS,
  partShare,
  retreatShare,
  schedule,
} from '../../apps/mobile/viewer/choreo.ts'
import { bezier, carry, easeIn, easeInOut, easeOut, settle } from '../../apps/mobile/viewer/curves.ts'
import { type Flight, fly } from '../../apps/mobile/viewer/flight.ts'
import { Transition } from '../../apps/mobile/viewer/motion.ts'

const FRAME = 1000 / 60
/** A bowl of soup: garnish on top, meat below it, broth under everything. */
const soup: Cast = {
  parts: [
    { height: 0.02, kind: 'drain' },
    { height: 0.031, kind: 'lift' },
    { height: 0.052, kind: 'lift' },
    { height: 0.044, kind: 'lift' },
  ],
  slots: [0, 3, 2, 0],
}

test('what sits on top leaves first, and the liquid goes last', () => {
  const plan = schedule(soup)
  const [broth = -1, meat = -1, garnish = -1, greens = -1] = plan.partStart
  assert.equal(garnish, 0, 'nothing waits before the first piece moves')
  assert.ok(garnish < greens && greens < meat && meat < broth)
  // A sauce lying on the plate goes after the food on it, even when it is measured higher.
  const plate = schedule({
    parts: [
      { height: 0.05, kind: 'recede' },
      { height: 0.01, kind: 'lift' },
    ],
    slots: [1],
  })
  assert.ok((plate.partStart[1] ?? 9) < (plate.partStart[0] ?? 0))
})

test('going back, the base lands first and the garnish last', () => {
  const plan = schedule(soup)
  // The clock runs down on the way back. A part is home once the clock passes its start.
  const home = [...plan.partStart].map((start, part) => ({ part, at: plan.span - start }))
  home.sort((a, b) => a.at - b.at)
  assert.deepEqual(
    home.map(({ part }) => part),
    [0, 1, 3, 2],
  )
  assert.equal(partShare(plan, 2, 0), 0)
  assert.equal(partShare(plan, 0, plan.span), 1)
})

test('the whole sequence stays short for any dish', () => {
  for (let parts = 1; parts <= 14; parts++) {
    for (let slots = 1; slots <= 8; slots++) {
      const plan = schedule({
        parts: Array.from({ length: parts }, (_, i) => ({ height: i, kind: i ? 'lift' : 'drain' }) as const),
        // The worst case: every ingredient on the page comes out of the last part to leave.
        slots: Array.from({ length: slots }, () => 0),
      })
      assert.ok(plan.span <= 1250, `${parts} parts, ${slots} slots take ${plan.span} ms`)
      assert.ok(plan.span >= 600)
      assert.ok(plan.retreat + 1 < plan.span)
    }
  }
  assert.ok(schedule(soup).span < 1100)
})

test('each ingredient sets off after its cooked part, and those from one part follow each other', () => {
  const plan = schedule(soup)
  for (const [slot, part] of soup.slots.entries())
    assert.ok((plan.slotStart[slot] ?? 0) > (plan.partStart[part] ?? 0), `slot ${slot}`)
  assert.ok((plan.slotStart[3] ?? 0) > (plan.slotStart[0] ?? 0), 'two from the broth do not fly as one')
  // The cooked piece is still there when its ingredient appears, so one becomes the other.
  for (const [slot, part] of soup.slots.entries())
    assert.ok((plan.slotStart[slot] ?? 0) < (plan.partStart[part] ?? 0) + PART_MS + 200)
})

test('a name arrives only after its ingredient has landed, and has time to settle', () => {
  const plan = schedule(soup)
  for (const slot of soup.slots.keys()) {
    const lands = (plan.slotStart[slot] ?? 0) + LAND * FLIGHT_MS
    assert.equal(landed(plan, slot, lands - 1), false)
    assert.equal(landed(plan, slot, lands), true)
    assert.ok(flightShare(plan, slot, lands) >= LAND)
    assert.ok(plan.span - lands >= LABEL_MS, 'the last name is in place when the motion ends')
    assert.equal(flightShare(plan, slot, plan.span), 1)
  }
  assert.equal(retreatShare(plan, 0), 0)
  assert.equal(retreatShare(plan, plan.span), 1)
})

test('curves start and end exactly, and a settle overshoots once and softly', () => {
  for (const curve of [easeIn, easeOut, easeInOut, carry, settle]) {
    assert.equal(curve(0), 0)
    assert.equal(curve(1), 1)
    assert.equal(curve(-3), 0)
    assert.equal(curve(7), 1)
  }
  let highest = 0
  let previous = 0
  let turns = 0
  let rising = true
  for (let n = 0.005; n <= 1; n += 0.005) {
    const value = settle(n)
    highest = Math.max(highest, value)
    if (value !== previous && value > previous !== rising) {
      rising = !rising
      turns++
    }
    previous = value
    for (const curve of [easeInOut, carry]) assert.ok(curve(n) >= curve(n - 0.005))
  }
  assert.ok(highest > 1.01 && highest < 1.09, `overshoot ${highest}`)
  assert.equal(turns, 1, 'one overshoot, not a rattle')
  assert.equal(bezier(2, 9, -4, 6, 0), 2)
  assert.equal(bezier(2, 9, -4, 6, 1), 6)
})

const blank = (): Flight => ({ x: 0, y: 0, grow: 0, lift: 0, turn: 0, bank: 0, weight: 0 })

test('a flight leaves upwards, arcs over its path and lands exactly square', () => {
  const out = blank()
  const from = { x: 195, y: 130 }
  const to = { x: 320, y: 96 }
  const at = (share: number) => ({ ...fly(out, share, from.x, from.y, to.x, to.y, 40, 0.3) })
  assert.deepEqual(at(0), { ...blank(), x: from.x, y: from.y, turn: at(0).turn })
  assert.ok(Math.abs(at(0).turn) > 60, 'it turns in flight')
  const end = at(1)
  assert.deepEqual(end, { x: to.x, y: to.y, grow: 1, lift: 0, turn: 0, bank: 0, weight: 1 })
  // Lifted before it travels: early on it has risen more than it has moved across.
  const early = at(0.12)
  assert.ok(from.y - early.y > Math.abs(early.x - from.x))
  // Screen heights grow downwards, so above the straight line means a smaller y.
  for (const share of [0.2, 0.35, 0.5]) {
    const point = at(share)
    const along = (point.x - from.x) / (to.x - from.x)
    assert.ok(point.y < from.y + (to.y - from.y) * along, `arc at ${share}`)
    assert.ok(point.y > Math.min(from.y, to.y) - 40 - 1, 'never higher than the room it was given')
  }
  // It is in place when its name appears, and only settles after that.
  const down = at(LAND)
  assert.ok(Math.hypot(down.x - to.x, down.y - to.y) < 0.01)
  assert.ok(Math.abs(at(0.9).turn) < 12 && at(0.9).grow > 0.97 && at(0.9).grow < 1.06)
})

test('a flight has no jumps, wherever it is interrupted', () => {
  const out = blank()
  let last = { ...fly(out, 0, 60, 200, 300, 80, 44, 0.8) }
  for (let share = 0.01; share <= 1.0001; share += 0.01) {
    const next = { ...fly(out, share, 60, 200, 300, 80, 44, 0.8) }
    assert.ok(Math.hypot(next.x - last.x, next.y - last.y) < 9, `step at ${share.toFixed(2)}`)
    assert.ok(Math.abs(next.grow - last.grow) < 0.06)
    assert.ok(Math.abs(next.turn - last.turn) < 9)
    last = next
  }
  // Pieces that go the other way turn the other way.
  assert.ok(
    fly(out, 0.3, 300, 80, 60, 200, 44, 0.8).turn * fly(blank(), 0.3, 60, 200, 300, 80, 44, 0.8).turn < 0,
  )
})

test('a change of mind in mid-flight slows, stops and comes back without a jump', () => {
  const t = new Transition()
  t.fit(1000)
  t.target(true)
  for (let i = 0; i < 24; i++) t.advance(FRAME)
  const before = t.clock
  assert.ok(Math.abs(before - 400) < 1, 'from rest it moves at full pace at once')
  t.target(false)
  assert.equal(t.clock, before)
  let last = before
  let highest = before
  let longest = 0
  const steps: number[] = []
  for (let i = 0; i < 12; i++) {
    t.advance(FRAME)
    steps.push(t.clock - last)
    longest = Math.max(longest, Math.abs(t.clock - last))
    highest = Math.max(highest, t.clock)
    last = t.clock
  }
  assert.ok(highest > before, 'it carries on a little before it turns')
  assert.ok(highest - before < 60)
  assert.ok(longest <= FRAME * 1.2, 'never faster than its own pace')
  // The pace changes smoothly: no step differs from the one before by more than a third of a frame.
  for (const [i, step] of steps.entries()) if (i) assert.ok(Math.abs(step - (steps[i - 1] ?? 0)) < FRAME / 3)
  assert.equal(t.state, 'REASSEMBLING')
  for (let i = 0; i < 80; i++) t.advance(FRAME)
  assert.equal(t.state, 'ASSEMBLED')
  assert.equal(t.clock, 0)
})

test('the motion keeps its place when the page changes its length, and reduced motion jumps', () => {
  const t = new Transition()
  t.fit(800)
  t.target(true)
  t.advance(400)
  assert.equal(t.progress, 0.5)
  t.fit(1000)
  assert.equal(t.progress, 0.5)
  t.advance(5000)
  assert.equal(t.state, 'DECONSTRUCTED')
  t.fit(900)
  assert.equal(t.progress, 1)
  assert.equal(t.moving, false)
  t.target(false, true)
  assert.deepEqual([t.state, t.clock, t.moving], ['ASSEMBLED', 0, false])
  // Going back is a little quicker than coming apart.
  const open = new Transition()
  const shut = new Transition()
  open.target(true)
  shut.target(true, true)
  shut.target(false)
  let opening = 0
  let closing = 0
  while (open.moving && opening++ < 999) open.advance(FRAME)
  while (shut.moving && closing++ < 999) shut.advance(FRAME)
  assert.ok(closing < opening && closing > opening * 0.7)
})

test('a return hurries through the end, where things have landed and only settle', () => {
  const plan = schedule(soup)
  assert.ok(plan.settled < plan.span && plan.settled > plan.retreat)
  for (const slot of soup.slots.keys()) assert.ok(landed(plan, slot, plan.settled))
  const run = (settled: number) => {
    const t = new Transition()
    t.fit(plan.span)
    t.settled = settled
    t.target(true, true)
    t.target(false)
    let frames = 0
    while (t.clock > plan.settled && frames++ < 999) t.advance(FRAME)
    return frames
  }
  // Something travels within a tenth of a second of the tap, instead of after the names have gone.
  assert.ok(run(plan.settled) * FRAME <= 100, `${run(plan.settled)} frames`)
  assert.ok(run(plan.settled) < run(Number.POSITIVE_INFINITY) / 2)
})
