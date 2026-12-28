import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hueOf, levelOf } from '../../apps/mobile/health/grade.ts'

test('a score is red under 50, yellow under 64 and green from there on', () => {
  assert.deepEqual([1, 49, 50, 63, 64, 100].map(levelOf), [
    ...['poor', 'poor', 'middling', 'middling', 'good', 'good'],
  ])
})
test('the colour goes from red through yellow to green and never back', () => {
  const hues = Array.from({ length: 100 }, (_, i) => hueOf(i + 1))
  assert.deepEqual(
    hues,
    hues.toSorted((a, b) => a - b),
  )
  // Red, yellow and green stay clearly apart where they meet.
  assert.ok(hueOf(50) - hueOf(49) >= 30)
  assert.ok(hueOf(64) - hueOf(63) >= 30)
})
