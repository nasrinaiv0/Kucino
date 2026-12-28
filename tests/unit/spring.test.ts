import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advance, type Feel, still } from '../../apps/mobile/shell/spring.ts'

const run = (feel: Feel, frame: number, time = 1) => {
  const spring = { ...still(), to: 100 }
  let most = 0
  for (let passed = 0; passed < time; passed += frame) {
    advance(spring, feel, frame)
    most = Math.max(most, spring.at)
  }
  return { ...spring, most }
}
test('a spring arrives and stays, held back fully it never swings past', () => {
  const held = run([0.25, 1], 1 / 60)
  assert.ok(Math.abs(held.at - 100) < 0.01 && Math.abs(held.speed) < 0.1)
  assert.ok(held.most <= 100.01)
  assert.ok(run([0.4, 0.6], 1 / 60).most > 105)
})
test('it moves the same on a slow and on a fast screen', () => {
  const [slow, fast] = [1 / 20, 1 / 120].map((frame) => run([0.2, 0.85], frame, 0.1).at)
  assert.ok(Math.abs((slow ?? 0) - (fast ?? 99)) < 3, `${slow} and ${fast}`)
})
