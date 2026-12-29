import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BufferAttribute, BufferGeometry, Mesh } from 'three'
import { layered } from '../../apps/mobile/viewer/clear.ts'
import { metalOf } from '../../apps/mobile/viewer/metal.ts'
import { workFor } from '../../tools/forge/recipes.ts'

test('only a whole note of four numbers makes a vessel metal', () => {
  assert.deepEqual(metalOf([0.72, 0.5, 0.5, -1]), [0.72, 0.5, 0.5, -1])
  for (const wrong of [undefined, null, 'metal', [], [1, 1, 1], [1, 1, 1, '0'], [1, 1, 1, Number.NaN]])
    assert.equal(metalOf(wrong), null)
})
test('clear food is drawn from the lowest face up and keeps every face', () => {
  const flat = (y: number) => [0, y, 0, 1, y, 0, 0, y, 1]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from([2, 0, 1].flatMap(flat)), 3))
  geometry.setAttribute(
    'color',
    new BufferAttribute(
      Float32Array.from({ length: 36 }, (_, i) => (i % 4 === 3 ? 0.25 : 1)),
      4,
    ),
  )
  geometry.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8])
  const mesh = new Mesh(geometry)
  assert.equal(layered(mesh), 0.25)
  assert.deepEqual([...(mesh.geometry.index?.array ?? [])], [3, 4, 5, 6, 7, 8, 0, 1, 2])
})
test('the forge leaves clear food as it was built, and still works on the solid pieces', () => {
  assert.deepEqual(workFor('Pictured pieces clear'), {})
  assert.ok('fade' in workFor('Pictured pieces'))
})
