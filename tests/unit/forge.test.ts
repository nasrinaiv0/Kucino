import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { type Body, compile, forge } from '../../tools/forge/engine.ts'
import { type Mesh, RETURNED, SENT } from '../../tools/forge/model.ts'

/** A ball with shared points, like the ones the sculpting scripts write. */
function ball(radius: number, height: number, sides = 16): Mesh {
  const points: number[] = []
  const faces: number[] = []
  for (let i = 0; i <= sides; i++)
    for (let j = 0; j <= sides; j++) {
      const [down, round] = [(i / sides) * Math.PI, (j / sides) * 2 * Math.PI]
      const n = [Math.sin(down) * Math.cos(round), Math.cos(down), Math.sin(down) * Math.sin(round)]
      const [x = 0, y = 0, z = 0] = n
      points.push(x * radius, y * radius + height, z * radius, x, y, z, 1, 1, 1, j / sides, i / sides)
      points.push(-Math.sin(round), 0, Math.cos(round), 1)
      if (i === sides || j === sides) continue
      const at = i * (sides + 1) + j
      if (i > 0) faces.push(at, at + 1, at + sides + 1)
      if (i < sides - 1) faces.push(at + 1, at + sides + 2, at + sides + 1)
    }
  return { points: Float32Array.from(points), faces: Uint32Array.from(faces) }
}
const body = (mesh: Mesh, work: Body['work'] = {}): Body => ({
  mesh,
  work,
  paint: [0.6, 0.3, 0.2],
  clear: false,
})
const TABLE = { size: 16, span: 0.7 }
let tool = ''
before(async () => {
  tool = await compile()
})

test('the forge gives the same bytes every time', async () => {
  const job = () =>
    forge(tool, 7, [body(ball(1, 0), { edge: 0.2, rounds: 1, relief: 'flesh', height: 0.02 })])
  const [first, second] = await Promise.all([job(), job()])
  assert.deepEqual(first, second)
})
test('rounding adds detail and keeps every value usable', async () => {
  const mesh = ball(1, 0)
  const { meshes } = await forge(tool, 7, [body(mesh, { edge: 0.2, rounds: 1, fade: 1 })])
  const [done] = meshes
  assert.ok(done && done.faces.length > mesh.faces.length)
  for (let i = 0; i < done.points.length; i += RETURNED) {
    const point = done.points.subarray(i, i + RETURNED)
    assert.ok(point.every(Number.isFinite))
    const [x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0] = point
    assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 0.03, 'stays round')
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-4, 'unit normal')
    for (const share of [point[15] ?? -1, point[16] ?? -1]) assert.ok(share >= 0 && share <= 1)
  }
})
test('foods shade each other and the table below them', async () => {
  const light = async (bodies: Body[]) => {
    const { meshes, shade } = await forge(tool, 7, bodies, TABLE)
    const under: number[] = []
    const done = meshes[0]?.points ?? []
    for (let i = 0; i < done.length; i += RETURNED)
      if ((done[i + 1] ?? 0) > 0.9) under.push(done[i + 15] ?? 0)
    return { top: under.reduce((a, b) => a + b, 0) / under.length, shade }
  }
  const alone = await light([body(ball(1, 0))])
  const covered = await light([body(ball(1, 0)), body(ball(1, 2.1))])
  assert.ok(alone.top > 0.95)
  assert.ok(covered.top < alone.top - 0.3)
  assert.equal(alone.shade.length, TABLE.size ** 2)
  const middle = alone.shade[(TABLE.size / 2) * TABLE.size + TABLE.size / 2] ?? 0
  assert.ok(middle > 0.6, 'dark where the food stands')
  assert.ok((alone.shade[0] ?? 1) < middle / 4, 'clear at the corner')
})
test('sauce, crumbs and drops lie on the food and nowhere else', async () => {
  const food = () => body(ball(1, 1.2))
  const room = (): Body => ({ ...body({ points: new Float32Array(), faces: new Uint32Array() }) })
  const lay = { hosts: [0], into: 1, count: 12, height: 0.5, up: 0.3 } as const
  for (const [kind, size] of [
    ['film', [0.1, 0.2]],
    ['crumbs', [0.03, 0.06]],
    ['drops', [0.03, 0.06]],
  ] as const) {
    const layer = { ...lay, kind, size, height: kind === 'film' ? 0.02 : 0.5 }
    const { meshes } = await forge(tool, 7, [food(), room()], undefined, [layer])
    const laid = meshes[1]
    assert.ok(laid?.faces.length, `${kind} is there`)
    let highest = 0
    for (let i = 0; i < laid.points.length; i += RETURNED) {
      const [x = 0, y = 0, z = 0] = laid.points.subarray(i, i + 3)
      const off = Math.hypot(x, y - 1.2, z) - 1
      assert.ok(off > -0.1 && off < 0.1, `${kind} touches the food: ${off}`)
      highest = Math.max(highest, off)
    }
    assert.ok(highest > 0, `${kind} can be seen`)
    const { meshes: again } = await forge(tool, 7, [food(), room()], undefined, [layer])
    assert.deepEqual(again, meshes)
  }
})
test('broken input stops the forge instead of making a broken model', async () => {
  const missing = ball(1, 0)
  missing.faces[0] = 99_999
  await assert.rejects(forge(tool, 7, [body(missing)]), /Forge failed/)
  const hollow = ball(1, 0)
  hollow.points[SENT] = Number.NaN
  await assert.rejects(forge(tool, 7, [body(hollow)]), /Forge failed/)
})
