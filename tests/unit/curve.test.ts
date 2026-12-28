import assert from 'node:assert/strict'
import { test } from 'node:test'
import { curve } from '../../apps/mobile/shell/curve.ts'

const size = { width: 120, height: 60, radius: 30, depth: 20 }
const dots = curve(size)
const at = (x: number, y: number) => {
  const from = (y * size.width + x) * 4
  return [dots[from] ?? 0, dots[from + 1] ?? 0] as const
}
const STRAIGHT = 128
const near = (value: number) => Math.abs(value - STRAIGHT) <= 1

test('light goes straight through the middle of the glass', () => {
  for (const [x, y] of [
    [60, 30],
    [50, 27],
    [70, 33],
  ] as const)
    assert.ok(at(x, y).every(near), `${x}, ${y}: ${at(x, y)}`)
})
test('at each side the glass looks further in, and hardest at the rim', () => {
  assert.ok(at(60, 0)[1] > 215 && near(at(60, 0)[0]), 'top looks down')
  assert.ok(at(60, 59)[1] < 40, 'bottom looks up')
  assert.ok(at(0, 30)[0] > 215, 'left looks right')
  assert.ok(at(119, 30)[0] < 40, 'right looks left')
  assert.ok(at(60, 0)[1] > at(60, 6)[1] && at(60, 6)[1] > at(60, 14)[1])
})
test('in a round end it looks towards the centre of that end', () => {
  const [x, y] = at(9, 9)
  assert.ok(x > 140 && y > 140 && Math.abs(x - y) <= 1)
})
test('a piece too small for the curve still has a middle', () => {
  const tiny = curve({ width: 8, height: 8, radius: 4, depth: 20 })
  assert.equal(tiny.length, 8 * 8 * 4)
  assert.ok(tiny.every(Number.isFinite))
})
