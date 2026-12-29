import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { compile, type Garments, retouch, type Touch } from '../../tools/forge/engine.ts'
import type { Mesh } from '../../tools/forge/model.ts'

const SIZE = 128
/** A flat square of `wide` cm at height `y`, facing up. `sheet` spreads the picture over it. */
function flat(wide: number, y: number, sheet = true, light = 1): Mesh {
  const [points, faces, steps]: [number[], number[], number] = [[], [], 24]
  for (let i = 0; i <= steps; i++)
    for (let j = 0; j <= steps; j++) {
      const [u, v] = [j / steps, i / steps]
      points.push((u - 0.5) * wide, y, (v - 0.5) * wide, 0, 1, 0, light, light, light)
      points.push(sheet ? u : 0.5, sheet ? v : 0.5, 1, 0, 0, 1)
      if (i === steps || j === steps) continue
      const at = i * (steps + 1) + j
      faces.push(at, at + steps + 1, at + 1, at + 1, at + steps + 1, at + steps + 2)
    }
  return { points: Float32Array.from(points), faces: Uint32Array.from(faces) }
}
const filled = (...rgb: number[]) => Uint8Array.from({ length: SIZE * SIZE * 3 }, (_, i) => rgb[i % 3] ?? 0)
const dish = (liquid: number, more: Garments['all'] = []): Garments => ({
  size: SIZE,
  less: SIZE,
  colour: filled(180, 120, 60),
  bumps: filled(128, 128, 255),
  shine: filled(90, 110, liquid),
  all: [{ mesh: flat(8, 0), worn: 'sheet' }, ...more],
})
const even: Touch = {
  seed: 7,
  depth: 1,
  fine: 0,
  broad: 0,
  fat: -1,
  gain: [
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
  ],
  colour: 1,
  contrast: 1,
}
const spot = (data: Uint8Array, x: number, y: number) =>
  [...data.subarray((y * SIZE + x) * 3, (y * SIZE + x) * 3 + 3)] as [number, number, number]
const middle = SIZE / 2
let tool = ''
before(async () => {
  tool = await compile()
})

test('retouching gives the same bytes every time', async () => {
  const touch = { ...even, fine: 0.5, broad: 0.3, fat: 1 }
  const [first, second] = await Promise.all([
    retouch(tool, touch, dish(255)),
    retouch(tool, touch, dish(255)),
  ])
  assert.deepEqual(first, second)
})
test('a covered spot becomes darker and an open one keeps its colour', async () => {
  const { colour } = await retouch(tool, even, dish(0, [{ mesh: flat(3, 0.25), worn: 'not' }]))
  const [under, open] = [spot(colour, middle, middle), spot(colour, 8, 8)]
  assert.ok(under[0] < open[0] - 25, `under ${under}, open ${open}`)
  assert.ok(Math.abs(open[0] - 180) <= 4 && Math.abs(open[2] - 60) <= 4, `open ${open}`)
})
test('what is not poured keeps its bumps and its shine', async () => {
  const before = dish(255)
  const { bumps, shine } = await retouch(tool, even, before)
  assert.deepEqual(spot(shine, middle, middle), spot(before.shine, middle, middle))
  assert.deepEqual(spot(bumps, middle, middle), spot(before.bumps, middle, middle))
})
test('broth gets a smooth, shining surface', async () => {
  const { shine } = await retouch(tool, { ...even, fat: 0 }, dish(255))
  const [film, rough] = spot(shine, middle, middle)
  assert.ok(film > 240 && rough < 40, `film ${film}, roughness ${rough}`)
})
test('the balance moves colours the way it is asked to', async () => {
  const warm = [
    [1.1, 1, 0.9],
    [1.1, 1, 0.9],
    [1.1, 1, 0.9],
  ] as const
  const plain = spot((await retouch(tool, even, dish(0))).colour, middle, middle)
  const done = spot((await retouch(tool, { ...even, gain: warm }, dish(0))).colour, middle, middle)
  assert.ok(done[0] > plain[0] && done[2] < plain[2], `${plain} became ${done}`)
})
test('strewn food gets its hollows in its corners', async () => {
  const strewn = { mesh: flat(2, 0.1, false, 0.5), worn: 'corners' } as const
  const { corners } = await retouch(tool, even, dish(0, [strewn, { mesh: flat(3, 0.4), worn: 'not' }]))
  assert.equal(corners[0], null)
  assert.equal(corners[2], null)
  const colours = corners[1]
  assert.ok(colours && colours.length === (strewn.mesh.points.length / 15) * 3)
  assert.ok(colours.every((one) => Number.isFinite(one) && one >= 0 && one <= 1))
  assert.ok((colours[Math.floor(colours.length / 2)] ?? 1) < 0.49)
})
