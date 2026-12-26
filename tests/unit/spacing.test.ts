import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { meshOf, open, partsOf, SENT } from '../../tools/forge/model.ts'

/** Foods shown as separate pieces. Everything else is one thing: a bowl, a bunch or a whole. */
const PIECES: Record<string, number> = {
  bay: 2,
  beans: 12,
  beef: 7,
  calamansi: 3,
  carrot: 5,
  chicken: 2,
  chili: 3,
  eggplant: 4,
  flan: 2,
  garlic: 9,
  ginger: 4,
  horseradish: 5,
  lamb: 7,
  onion: 2,
  oxtail: 3,
  papaya: 2,
  pear: 2,
  pork: 6,
  shrimp: 4,
  taro: 4,
  tomato: 2,
  ube_ice: 2,
  // One bunch each: a loose stem or strand is thin enough to stand apart at this size.
  chili_leaves: 2,
  spaghetti: 3,
}
const SIZE = 420
/** The food's silhouette as the app looks at it, 43 degrees above the table. */
function silhouette(name: string) {
  const model = open(readFileSync(`content/raw/${name}.glb`))
  const meshes = partsOf(model).map((part) => meshOf(model, part))
  const [rise, fall] = [Math.sin((43 * Math.PI) / 180), Math.cos((43 * Math.PI) / 180)]
  const seen = meshes.map(({ points, faces }) => {
    const flat = new Float64Array((points.length / SENT) * 2)
    for (let i = 0; i < flat.length / 2; i++) {
      const [x = 0, y = 0, z = 0] = points.subarray(i * SENT, i * SENT + 3)
      flat[i * 2] = x
      flat[i * 2 + 1] = z * rise - y * fall
    }
    return { flat, faces }
  })
  let reach = 0
  for (const { flat } of seen) for (const v of flat) reach = Math.max(reach, Math.abs(v))
  const scale = (SIZE / 2 - 3) / reach
  const ink = new Uint8Array(SIZE * SIZE)
  for (const { flat, faces } of seen)
    for (let f = 0; f < faces.length; f += 3) {
      const at = (k: number, axis: number) => (flat[(faces[f + k] ?? 0) * 2 + axis] ?? 0) * scale + SIZE / 2
      const [ax, ay, bx, by, cx, cy] = [at(0, 0), at(0, 1), at(1, 0), at(1, 1), at(2, 0), at(2, 1)]
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      // Corners count too, so slivers thinner than a dot still leave a mark.
      for (const [x, y] of [
        [ax, ay],
        [bx, by],
        [cx, cy],
      ] as const)
        ink[Math.floor(y) * SIZE + Math.floor(x)] = 1
      if (!area) continue
      for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y++)
        for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
          const u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area
          const v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area
          if (u >= 0 && v >= 0 && u + v <= 1) ink[y * SIZE + x] = 1
        }
    }
  return ink
}
/** Counts the islands of a silhouette, larger than a stray dot. */
function islands(ink: Uint8Array) {
  let count = 0
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start]) continue
    const queue = [start]
    ink[start] = 0
    let size = 0
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      size++
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const next = at + dy * SIZE + dx
          if (!ink[next]) continue
          ink[next] = 0
          queue.push(next)
        }
    }
    if (size > 12) count++
  }
  return count
}

test('no piece of raw food hides, touches or cuts into another', () => {
  const found: Record<string, number> = {}
  for (const file of readdirSync('content/raw').filter((name) => name.endsWith('.glb'))) {
    const name = file.slice(0, -4)
    const count = islands(silhouette(name))
    if (count !== (PIECES[name] ?? 1)) found[name] = count
  }
  assert.deepEqual(found, {})
})
