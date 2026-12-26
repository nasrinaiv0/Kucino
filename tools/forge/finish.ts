import { createHash } from 'node:crypto'
import { makeRoom, placed } from './cover.ts'
import { type Body, forge } from './engine.ts'
import { close, type Finished, type Mesh, meshOf, open, paintOf, partsOf, RETURNED } from './model.ts'
import { HEAPED, HEAPS, type Heap, LAYERS, workFor } from './recipes.ts'

/** Shadow grids: spots along each side, and reach as a share of the food's width. */
const TABLE = { cooked: { size: 64, span: 0.64 }, raw: { size: 40, span: 0.64 } } as const

/** Shrinks what a heap covers, so its smooth core never shows between the grains. */
function tuck(mesh: Mesh, heap: Heap, share: number) {
  for (let i = 0; i < mesh.points.length; i += 15)
    for (let k = 0; k < 3; k++) {
      const middle = heap.middle[k] ?? 0
      mesh.points[i + k] = middle + ((mesh.points[i + k] ?? 0) - middle) * share
    }
}
/** Raw ingredients turn about their middle, which relief can shift by a hair. */
function centre(meshes: Finished[]) {
  for (let k = 0; k < 3; k++) {
    let low = Infinity
    let high = -Infinity
    for (const { points } of meshes)
      for (let i = k; i < points.length; i += RETURNED) {
        low = Math.min(low, points[i] ?? low)
        high = Math.max(high, points[i] ?? high)
      }
    for (const { points } of meshes)
      for (let i = k; i < points.length; i += RETURNED) points[i] = (points[i] ?? 0) - (low + high) / 2
  }
}
const seedOf = (id: string) => createHash('sha256').update(id).digest().readUInt16LE(0)
/** Takes one authored model through the forge. `key` is its kind and its name: `cooked/adobo`. */
export async function finish(tool: string, key: string, source: Buffer) {
  const model = open(source)
  if (model.doc.asset.extras?.forge) throw new Error(`${key} has already been through the forge`)
  const id = key.slice(key.indexOf('/') + 1)
  const layers = LAYERS[key] ?? []
  makeRoom(model, layers)
  const parts = partsOf(model)
  const bodies: Body[] = []
  const raw = key.startsWith('raw/')
  for (const part of parts) {
    const work = workFor(part.material.name)
    const heap = key.startsWith('cooked/') ? HEAPS[id] : undefined
    const mesh = meshOf(model, part)
    if (heap && work.under) tuck(mesh, heap, work.under)
    if (work.shade && part.material.occlusionTexture) part.material.occlusionTexture.strength = work.shade
    bodies.push({
      mesh,
      work,
      paint: await paintOf(model, part),
      clear: part.material.alphaMode === 'BLEND',
      heap: HEAPED.test(part.material.name) ? heap : undefined,
    })
  }
  const table = raw ? TABLE.raw : TABLE.cooked
  const { meshes, shade } = await forge(tool, seedOf(key), bodies, table, placed(model, layers))
  if (process.env.DETAIL)
    parts.forEach((part, i) => {
      const [before, after] = [(bodies[i]?.mesh.faces.length ?? 0) / 3, (meshes[i]?.faces.length ?? 0) / 3]
      console.log(' ', part.material.name.padEnd(24), before, '->', after)
    })
  if (raw) centre(meshes)
  const digest = createHash('sha256').update(source).digest('hex')
  return close(model, meshes, { forge: 1, source: digest }, { ...table, values: shade }, raw)
}
