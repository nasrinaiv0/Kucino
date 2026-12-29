import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bow, curve } from '../../apps/mobile/shell/curve.ts'

const size = { width: 120, height: 60, radius: 30, depth: 20, pull: 0, margin: 0 }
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
  const tiny = curve({ width: 8, height: 8, radius: 4, depth: 20, pull: 0, margin: 0 })
  assert.equal(tiny.length, 8 * 8 * 4)
  assert.ok(tiny.every(Number.isFinite))
})
test('a lens enlarges inside its rim and squeezes what lies past it into the rim, all the way round', () => {
  const [deep, reach, pull] = [20, 6, 1.1]
  const seen = (inward: number) => inward + bow(1 - inward / deep, pull) * reach
  assert.equal(seen(deep), deep)
  assert.ok(seen(0) < -5, 'the rim looks out past the glass')
  // It never folds back, or a thing would be seen twice, and the outside is a thin band.
  for (let at = 0; at < deep; at += 0.25) assert.ok(seen(at + 0.25) > seen(at), `${at}`)
  assert.ok(seen(4) > 7)
  const [wide, tall, margin] = [120, 80, 10]
  const lens = curve({ width: wide, height: tall, radius: 30, depth: deep, pull, margin })
  const look = (x: number, y: number) => lens[(y * wide + x) * 4 + 1] ?? 0
  assert.ok(look(60, margin) < 90, 'at the rim up and out')
  assert.ok(look(60, margin + 6) > 140, 'inside it down and in')
  assert.ok(near(look(60, 40)))
})
