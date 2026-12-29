import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { clearModel, Figure, inspect } from '../../apps/mobile/viewer/figure.ts'
import { contains } from '../../apps/mobile/viewer/space.ts'

test('conservative all-yaw support bounds enclose every real vertex, including off-axis children', () => {
  const asset = new Group()
  const child = new Mesh(new SphereGeometry(0.7, 16, 20), new MeshBasicMaterial())
  child.position.set(0.8, -0.12, 0.5)
  child.scale.set(1, 0.4, 1.5)
  child.rotation.z = 0.35
  asset.add(child)
  const shape = new Figure(asset)
  let previous = 0
  for (let pitch = 12; pitch <= 86; pitch += 9) {
    for (let yaw = 0; yaw <= 360; yaw += 12) {
      const slot = { x: 75, y: 20, w: 124, h: 92 }
      const pose = shape.pose(slot, yaw, pitch, 1)
      const box = shape.apply(pose, 400, 240)
      const actual = new Box3().setFromObject(shape.pivot, true).expandByScalar(-0.001)
      assert(box.containsBox(actual), 'projection must cover rotating mesh')
      const rect = inspect(box, 400, 240)
      assert(contains(slot, rect))
      assert(box.containsPoint(actual.getCenter(new Vector3())))
      if (yaw) assert.equal(pose.scale, previous, 'no yaw pumping')
      previous = pose.scale
    }
  }
  let disposed = 0
  child.geometry.addEventListener('dispose', () => disposed++)
  child.material.addEventListener('dispose', () => disposed++)
  clearModel(asset)
  assert.equal(disposed, 2)
})

test('the frame is filled by the pan, and its handles reach at most an eighth past it', () => {
  const frame = { x: 0, y: 0, w: 200, h: 400 }
  const pan = (reach: number, name: string) => {
    const asset = new Group()
    asset.add(new Mesh(new SphereGeometry(1, 48, 24), new MeshBasicMaterial()))
    const grip = new Mesh(new SphereGeometry(0.05, 12, 12), new MeshBasicMaterial())
    grip.position.x = reach - 0.05
    const other = grip.clone()
    other.position.x = -grip.position.x
    grip.name = other.name = name
    asset.add(grip, other)
    return new Figure(asset).pose(frame, 0, 20, 1).scale
  }
  const bare = pan(1, 'vessel_handles')
  assert(Math.abs(pan(1.1, 'vessel_handles') / bare - 1) < 0.01, 'short handles change nothing')
  assert(Math.abs(pan(1.5, 'vessel_handles') / (bare / (1.5 * 0.88)) - 1) < 0.01, 'long ones hold it back')
  assert(Math.abs(pan(1.1, 'food_bone') / (bare / 1.1) - 1) < 0.01, 'anything else counts in full')
})
