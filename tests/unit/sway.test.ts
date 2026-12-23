import assert from 'node:assert/strict'
import test from 'node:test'
import { type Motion, NATURES, Sway } from '../../apps/mobile/viewer/sway.ts'

const FRAME = 1000 / 60
const still: Motion = { x: 0, yaw: 0, tip: 0 }
/** The bowls hold broth to 97 mm from the middle, 14 mm below the rim. */
const RADIUS = 0.097
const SPARE = 0.014
/** Runs the dish along a path and returns the highest the liquid stood. */
function run(sway: Sway, frames: number, path: (second: number) => Motion) {
  let highest = 0
  for (let i = 0; i <= frames; i++) {
    sway.advance(FRAME, path((i * FRAME) / 1000))
    highest = Math.max(highest, sway.rise(RADIUS))
  }
  return highest
}
const liquid = (sway: Sway) => {
  const [part] = sway.parts
  assert.ok(part)
  return part
}

test('liquid climbs the side that is left behind, and food follows it', () => {
  const sway = new Sway(NATURES.soup, 4)
  run(sway, 8, (s) => ({ ...still, x: 1.5 * s * s }))
  assert.ok(liquid(sway).x < -0.01, 'moving right leaves the liquid high on the left')
  assert.ok(sway.parts.every((part) => part.x < 0))
  assert.ok(new Set(sway.parts.map((part) => part.x.toFixed(6))).size > 1, 'pieces do not move as one')
})
test('everything comes to rest exactly where it was made', () => {
  for (const nature of Object.values(NATURES)) {
    const sway = new Sway(nature, 6)
    run(sway, 10, (s) => ({ x: s * 0.8, yaw: s * 200, tip: 0.6 }))
    assert.ok(sway.moving)
    const end = { x: 0.13, yaw: 33, tip: 0 }
    run(sway, 60 * 4, () => end)
    assert.equal(sway.moving, false)
    assert.deepEqual([sway.lean, sway.twist, sway.spin], [0, 0, 0])
    assert.ok(sway.parts.every((part) => part.x === 0 && part.z === 0))
  }
})
test('a normal swipe stays in the bowl, and pulling too far does not', () => {
  const swipe = run(new Sway(NATURES.soup, 1), 30, (s) => ({ ...still, x: 0.1 * Math.min(1, s / 0.25) ** 2 }))
  const pulled = run(new Sway(NATURES.soup, 1), 60, (s) => ({
    x: 0.1 * Math.min(1, s / 0.3),
    yaw: 0,
    tip: Math.min(1, s / 0.4),
  }))
  assert.ok(swipe < SPARE * 0.92, `a swipe raised it ${swipe}`)
  assert.ok(pulled > SPARE * 1.3, `a long pull raised it only ${pulled}`)
})
test('a plate of rice barely moves where a soup swings', () => {
  const path = (s: number): Motion => ({ ...still, x: 0.8 * s * s })
  assert.ok(run(new Sway(NATURES.dry, 1), 12, path) < run(new Sway(NATURES.soup, 1), 12, path) / 3)
})
test('turning past north does not count as a full turn', () => {
  const sway = new Sway(NATURES.soup, 1)
  sway.advance(FRAME, { ...still, yaw: 359 })
  sway.advance(FRAME, { ...still, yaw: 1 })
  assert.ok(Math.abs(sway.spin) < 2.2)
})
test('slow frames do not make a gentle turn look like a throw', () => {
  const highest = (frame: number) => {
    const sway = new Sway(NATURES.soup, 1)
    let top = 0
    for (let at = 0; at <= 1200; at += frame) {
      const left = Math.exp(-at / 220)
      sway.advance(at ? frame : 0, { ...still, yaw: -26 * left })
      top = Math.max(top, sway.rise(RADIUS))
    }
    return top
  }
  for (const frame of [8, 17, 60, 150, 400])
    assert.ok(highest(frame) < SPARE * 0.92, `${frame} ms frames raised it ${highest(frame)}`)
})
test('odd frame times never throw the food out of the bowl', () => {
  const sway = new Sway(NATURES.soup, 3)
  for (const [i, ms] of [0, 4, 900, 16, -5, 120, 0, 33].entries())
    sway.advance(ms, { x: i % 2 ? 4 : -4, yaw: i * 170, tip: i % 2 ? 1 : -1 })
  for (const part of sway.parts) {
    assert.ok(Number.isFinite(part.x) && Math.abs(part.x) <= 0.42)
    assert.ok(Number.isFinite(part.z) && Math.abs(part.z) <= 0.42)
  }
  assert.ok(Math.abs(sway.lean) < 0.7)
})
