import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderLib,
  UniformsUtils,
} from 'three'
import { ClearMaterial, layered } from '../../apps/mobile/viewer/clear.ts'
import { FoodMaterial } from '../../apps/mobile/viewer/food.ts'
import { MetalMaterial, metalOf } from '../../apps/mobile/viewer/metal.ts'
import { MoistMaterial } from '../../apps/mobile/viewer/moist.ts'
import { dress } from '../../apps/mobile/viewer/surface.ts'

/** A sheet of food, standing upright, whose corners all hide this share of what is behind them. */
function sheet(name: string, marks: Record<string, unknown> = {}, hides = 1) {
  const geometry = new PlaneGeometry(1, 1, 1, 8)
  const { count } = geometry.getAttribute('position')
  const colours = Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 === 3 ? hides : 1))
  geometry.setAttribute('color', new BufferAttribute(colours, 4))
  const material = Object.assign(new MeshStandardMaterial({ vertexColors: true }), { name })
  material.userData = marks
  return new Mesh(geometry, material)
}
function dressed(...meshes: Mesh[]) {
  const root = new Group()
  root.add(...meshes)
  dress(root)
  return meshes.map(({ material }) => material)
}

test('a dish that was read for wetness gets the new look, and all others keep theirs', () => {
  const [plate, food, noodle, brass] = dressed(
    sheet('Glazed inside'),
    sheet('Pictured pieces', { moist: 1, laid: 1 }),
    sheet('Pictured pieces clear', { moist: 1, laid: 1, clear: 1 }, 0.7),
    sheet('Glazed outside', { metal: [0.84, 0.3, 0.5, -1] }),
  )
  assert.equal(plate?.constructor, FoodMaterial)
  assert.equal(food?.constructor, MoistMaterial)
  assert.equal(noodle?.constructor, ClearMaterial)
  assert.ok(noodle instanceof ClearMaterial && noodle.transparent)
  assert.equal(brass?.constructor, MetalMaterial)
  const old = dressed(sheet('Glazed inside'), sheet('Pictured pork'), sheet('Pictured soup'))
  for (const material of old) assert.equal(material?.constructor, FoodMaterial)
})
test('a noodle throws a shadow, a film of juice does not', () => {
  const [noodle, film] = [0.8, 0.2].map((hides) =>
    sheet('Pictured pieces clear', { moist: 1, clear: 1 }, hides),
  )
  assert.ok(noodle && film)
  dressed(noodle, film)
  assert.deepEqual([noodle.userData.casts, film.userData.casts], [true, false])
})
test('clear food is drawn from the lowest face up, and no face is lost', () => {
  const mesh = sheet('Pictured pieces clear')
  const { index: before } = mesh.geometry
  layered(mesh)
  const { index, attributes } = mesh.geometry
  assert.ok(index && before && attributes.position)
  const high = Array.from({ length: index.count / 3 }, (_, f) =>
    [0, 1, 2].reduce((sum, k) => sum + (attributes.position?.getY(index.getX(f * 3 + k)) ?? 0), 0),
  )
  assert.deepEqual(
    high,
    high.toSorted((a, b) => a - b),
  )
  assert.deepEqual([...index.array].sort(), [...before.array].sort())
})
test('every change to the shaders of three.js still finds its place', () => {
  const kinds = dressed(
    sheet('Pictured pieces', { moist: 1 }),
    sheet('Pictured pieces clear', { moist: 1, clear: 1 }),
    sheet('Glazed inside', { metal: [1, 0.3, 0.5, 90] }),
  )
  const keys = kinds.map((material) => {
    assert.ok(material instanceof MeshPhysicalMaterial)
    const { vertexShader, fragmentShader, uniforms } = ShaderLib.physical
    const shader = { vertexShader, fragmentShader, uniforms: UniformsUtils.clone(uniforms) }
    // Throws when a line it looks for is gone.
    Reflect.apply(material.onBeforeCompile, material, [shader])
    assert.notEqual(shader.fragmentShader, fragmentShader)
    return material.customProgramCacheKey()
  })
  assert.equal(new Set(keys).size, 3)
  assert.equal(metalOf([1, 2, 3]), null)
  assert.equal(metalOf('brass'), null)
})
