import assert from 'node:assert/strict'
import { test } from 'node:test'
import { foundSlow, keepsUp } from '../../apps/mobile/shell/pace.ts'

const frames = (late: number, all = 200) => Array.from({ length: all }, (_, i) => (i < late ? 50 : 16.7))
test('a phone is judged only once enough of its frames were seen', () => {
  assert.equal(keepsUp(frames(100, 120)), null)
})
test('a few late frames are no reason to take the glass away, many are', () => {
  assert.equal(keepsUp(frames(20)), true)
  assert.equal(keepsUp(frames(100)), false)
})
test('a slow phone is judged afresh after two weeks', () => {
  const day = 86_400_000
  assert.equal(foundSlow(String(100 * day), 105 * day), true)
  assert.equal(foundSlow(String(100 * day), 115 * day), false)
  assert.equal(foundSlow(String(100 * day), 99 * day), false)
  assert.equal(foundSlow('nonsense', day), false)
  assert.equal(foundSlow(null, day), false)
})
