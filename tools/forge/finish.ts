import { createHash } from 'node:crypto'
import { makeRoom, placed } from './cover.ts'
import { type Body, forge } from './engine.ts'
import { gloss, type Serving } from './gloss.ts'
import {
  close,
  type Finished,
  hiddenOf,
  type Mesh,
  meshOf,
  open,
  paintOf,
  partsOf,
  RETURNED,
  SENT,
} from './model.ts'
import { HEAPED, HEAPS, type Heap, LAYERS, type Work, workFor } from './recipes.ts'
import { touching, touchUp } from './touch.ts'

/** Shadow grids: spots along each side, and reach as a share of the food's width. */
const TABLE = { cooked: { size: 64, span: 0.64 }, raw: { size: 40, span: 0.64 } } as const
/** A dish raised from a photograph stands on a small foot, which has to be seen to touch the table. */
const PLATED = { size: 96, span: 0.72, seat: 1 }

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
/** Only the light and shade of a work order, for food that is not to change its form. */
function unshaped({ fade, clear, shade }: Work): Work {
  return {
    ...(fade !== undefined && { fade }),
    ...(clear !== undefined && { clear }),
    ...(shade !== undefined && { shade }),
  }
}
/** The forge puts the corners in another order, so each finds its own share again by where it stands. */
function keepClear(hidden: Float32Array, before: Float32Array, after: Float32Array) {
  const key = (points: Float32Array, i: number) =>
    [0, 1, 2].map((k) => Math.round((points[i + k] ?? 0) * 2e3)).join()
  const known = new Map<string, number>()
  hidden.forEach((v, i) => {
    known.set(key(before, i * SENT), v)
  })
  for (let i = 0; i < after.length; i += RETURNED) {
    const own = known.get(key(after, i))
    if (own === undefined) throw new Error('A clear piece changed its shape')
    after[i + 16] = 1 - own
  }
}
const seedOf = (id: string) => createHash('sha256').update(id).digest().readUInt16LE(0)
/**
 * Takes one authored model through the forge. `key` is its kind and its name: `cooked/adobo`.
 * `serving` is given for a dish raised from a photograph, and says how moist it is.
 */
export async function finish(tool: string, key: string, source: Buffer, serving?: Serving) {
  const model = open(source)
  if (model.doc.asset.extras?.forge) throw new Error(`${key} has already been through the forge`)
  const id = key.slice(key.indexOf('/') + 1)
  const layers = LAYERS[key] ?? []
  makeRoom(model, layers)
  const parts = partsOf(model)
  // A dish built in layers has its shape already. Its tops and sides are separate parts that meet along
  // an edge, and shaping each on its own would open a crack between them.
  const layered = parts.some(({ material }) => material.name.endsWith(' side'))
  const bodies: Body[] = []
  const raw = key.startsWith('raw/')
  const hidden = parts.map((part) => hiddenOf(model, part))
  for (const [i, part] of parts.entries()) {
    const found = workFor(part.material.name)
    const work = layered ? unshaped(found) : found
    const heap = key.startsWith('cooked/') ? HEAPS[id] : undefined
    const mesh = meshOf(model, part)
    if (heap && work.under) tuck(mesh, heap, work.under)
    if (work.shade && part.material.occlusionTexture) part.material.occlusionTexture.strength = work.shade
    bodies.push({
      mesh,
      work,
      paint: await paintOf(model, part),
      // A film of juice throws no shade on the plate under it. A noodle still does, though it is glassy.
      clear: part.material.alphaMode === 'BLEND' || (hidden[i]?.mean ?? 1) < 0.5,
      heap: HEAPED.test(part.material.name) ? heap : undefined,
    })
  }
  const table = raw ? TABLE.raw : serving ? PLATED : TABLE.cooked
  const { meshes, shade } = await forge(tool, seedOf(key), bodies, table, placed(model, layers))
  if (process.env.DETAIL)
    parts.forEach((part, i) => {
      const [before, after] = [(bodies[i]?.mesh.faces.length ?? 0) / 3, (meshes[i]?.faces.length ?? 0) / 3]
      console.log(' ', part.material.name.padEnd(24), before, '->', after)
    })
  if (raw) centre(meshes)
  const digest = createHash('sha256').update(source).digest('hex')
  const spill = serving && (await gloss(tool, model, serving))
  if (serving)
    await touchUp(tool, model, meshes, seedOf(key), {
      ...touching.parse(serving),
      soup: serving.soup,
      wet: serving.wet,
    })
  hidden.forEach((own, i) => {
    const [before, after] = [bodies[i]?.mesh.points, meshes[i]?.points]
    if (own && before && after) keepClear(own.values, before, after)
  })
  const extras = { forge: 1, source: digest, ...(serving && { spill }) }
  return close(model, meshes, extras, { size: table.size, span: table.span, values: shade }, raw)
}
