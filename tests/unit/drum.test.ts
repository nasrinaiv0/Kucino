import assert from 'node:assert/strict'
import { test } from 'node:test'
import { offset, place, settle, spring } from '../../apps/mobile/gallery/drum.ts'

test('photos wrap around the cylinder by the shortest way', () => {
  assert.equal(offset(0, 0, 8), 0)
  assert.equal(offset(7, 0, 8), -1)
  assert.equal(offset(1, 7, 8), 2)
  assert.equal(offset(0, 8, 8), 0)
  assert.equal(offset(2, -7, 8), 1)
  assert.ok(Math.abs(offset(3, 0.5, 6) - 2.5) < 1e-9)
})

test('the front photo is flat and opaque, the far side is hidden', () => {
  assert.deepEqual(place(0, 40), { angle: 0, opacity: 1, hidden: false })
  const side = place(1, 40)
  assert.equal(side.angle, 40)
  assert.ok(side.opacity > 0.3 && side.opacity < 1 && !side.hidden)
  assert.ok(place(3, 40).hidden)
  assert.equal(place(-1, 40).angle, -40)
})

test('a flick carries on to a later photo, a small drag returns', () => {
  assert.equal(settle(0.2, 0, 0), 0)
  assert.equal(settle(0.3, 0, 0), 1)
  assert.equal(settle(-0.3, 0, 0), -1)
  assert.equal(settle(0.6, 0, 0), 1)
  assert.equal(settle(0.2, 2.5, 0), 1)
  assert.equal(settle(-0.2, -2.5, 0), -1)
  assert.equal(settle(0.5, 90, 0), 3)
  assert.equal(settle(-0.5, -90, 0), -3)
})

test('the spring comes to rest on its target without large overshoot', () => {
  let state = { position: 0, velocity: 0 }
  let highest = 0
  for (let frame = 0; frame < 120; frame++) {
    state = spring(state, 1, 1 / 60)
    highest = Math.max(highest, state.position)
  }
  assert.ok(Math.abs(state.position - 1) < 0.001 && Math.abs(state.velocity) < 0.01)
  assert.ok(highest < 1.05)
  const stalled = spring({ position: 0, velocity: 0 }, 1, 5)
  assert.ok(stalled.position >= 0 && stalled.position < 1.1, 'a paused tab must not explode')
})
