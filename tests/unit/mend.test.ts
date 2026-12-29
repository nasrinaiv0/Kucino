import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mend } from '../../tools/mend.ts'

/** A square of 1 by 1 with a tiny one in its middle, whose first corner looks down. */
const cloth = () => {
  const small = 0.01
  const flat = [-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0, 0, 0, small, small, small]
  const corners = Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2] ?? 0, flat[i * 2 + 1] ?? 0])
  return new Map([
    ['POSITION', Float32Array.from(corners.flatMap(([x = 0, z = 0]) => [x, 0, z]))],
    ['NORMAL', Float32Array.from(corners.flatMap((_, i) => [0, i === 4 ? -1 : 1, 0]))],
    ['TANGENT', Float32Array.from(corners.flatMap((_, i) => (i === 4 ? [-1, 0, 0, 1] : [1, 0, 0, -1])))],
    ['TEXCOORD_0', Float32Array.from(corners.flatMap(([x = 0, z = 0]) => [x + 0.5, z + 0.5]))],
  ])
}
const fold = Uint32Array.of(4, 5, 6)

test('a corner of a fold that lights a large triangle afterwards is turned to face out', () => {
  const values = cloth()
  assert.equal(mend(fold, Uint32Array.of(0, 1, 4, 1, 2, 4), values), 1)
  assert.deepEqual([...(values.get('NORMAL') ?? [])].slice(12, 15), [0, 1, 0])
  const [x, y, z, hand] = [...(values.get('TANGENT') ?? [])].slice(16, 20)
  assert.ok(x === 1 && Math.abs(y ?? 1) < 1e-6 && Math.abs(z ?? 1) < 1e-6)
  assert.equal(hand, -1)
})

test('one that keeps its size stays as the forge left it', () => {
  const values = cloth()
  assert.equal(mend(fold, fold, values), 0)
  assert.deepEqual(values, cloth())
})

test('a thin leaf whose two sides cancel out keeps the directions it had', () => {
  const values = cloth()
  mend(fold, Uint32Array.of(0, 1, 4, 0, 4, 1), values)
  assert.deepEqual([...(values.get('NORMAL') ?? [])].slice(12, 15), [0, -1, 0])
  assert.deepEqual([...(values.get('TANGENT') ?? [])].slice(16, 19), [-1, 0, 0])
})

test('a corner where the picture runs nowhere keeps a direction of full length', () => {
  const values = cloth()
  values.set('TEXCOORD_0', new Float32Array(14))
  mend(fold, Uint32Array.of(0, 1, 4, 1, 2, 4), values)
  assert.equal(Math.hypot(...[...(values.get('TANGENT') ?? [])].slice(16, 19)), 1)
})
