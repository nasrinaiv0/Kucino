import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { APART, aside, joined, outline } from '../../apps/mobile/explore/drops.ts'

const R = 23
/** The numbers of a path, in the order they were written. */
const numbers = (path: string) => (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)

test('two drops are two whole circles until they reach for each other', () => {
  assert.equal(joined(0), 0)
  assert.equal(joined(0.1), 0)
  const apart = outline({ x: 73, y: 23 }, { x: 73, y: 94 }, R, 0)
  assert.equal(apart.match(/Z/g)?.length, 2)
  assert.equal(apart.includes('C'), false)
})
test('at the end they are one pill with straight sides, 96 by 46', () => {
  const pill = outline({ x: 73, y: 23 }, { x: 73 - APART, y: 23 }, R, joined(1))
  assert.equal(pill, 'M73 46C48 46 48 46 23 46A23 23 0 1 1 23 0C48 0 48 0 73 0A23 23 0 1 1 73 46Z')
})
test('on the way the drops never run into each other, and each step is a small one', () => {
  const way = Array.from({ length: 72 }, (_, step) => step / 71)
  let before: number | undefined
  for (const on of way) {
    const across = APART * aside(on)
    const down = 71 * (1 - on)
    const far = Math.hypot(across, down)
    assert.ok(far > 2 * R + 2, `${far} at ${on}`)
    if (before !== undefined) assert.ok(Math.abs(far - before) < 2, `${far} after ${before}`)
    before = far
    const path = outline({ x: 73, y: 23 }, { x: 73 - across, y: 23 + down }, R, joined(on))
    assert.ok(numbers(path).every(Number.isFinite), path)
  }
})
test('one drop alone is one circle, as where nothing can be filtered', () => {
  const one = outline({ x: 73, y: 23 }, { x: 73, y: 23 }, R, joined(0.5))
  assert.equal(one.match(/Z/g)?.length, 1)
})
