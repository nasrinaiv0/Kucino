import assert from 'node:assert/strict'
import test from 'node:test'
import { doubled } from '../../apps/mobile/viewer/orbit.ts'

const first = { x: 195, y: 115, at: 1000, seen: 1002 }

test('two quick taps in one place are a double tap', () => {
  assert.ok(doubled(first, { x: 200, y: 118, at: 1180 }))
  assert.ok(!doubled(first, { x: 200, y: 118, at: 1300 }))
  assert.ok(!doubled(first, { x: 260, y: 118, at: 1180 }))
})
test('a frame that holds up the first tap does not split a double tap', () => {
  assert.ok(doubled({ ...first, seen: 1280 }, { x: 195, y: 115, at: 1285 }))
  assert.ok(!doubled({ ...first, seen: 1700 }, { x: 195, y: 115, at: 1720 }))
})
