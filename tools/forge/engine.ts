import { execFile, spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { type Finished, type Mesh, RETURNED } from './model.ts'
import { type Heap, KINDS, type Layer, RELIEFS, type Work } from './recipes.ts'

const MAGIC = 0x3147464b
const SKIN = 0x534b494e
const TOUCH = 0x48435452
const LIGHT = { rays: 128, inner: 20, reach: 2.25 }
const run = promisify(execFile)
/** One part of a food, with its own work order. */
export type Body = {
  mesh: Mesh
  work: Work
  /** Average colour in linear light, for the light it throws on its neighbours. */
  paint: readonly [number, number, number]
  /** Glass and stock let light through and need none of their own. */
  clear: boolean
  heap?: Heap | undefined
}
/** A layer with its foods named by their place in the list of bodies. */
export type Laid = Omit<Layer, 'on' | 'into'> & { hosts: readonly number[]; into: number }
/**
 * Spots along each side of the shadow grid, and its reach as a share of the food's width. `seat`
 * gathers the shadow where a dish touches the table, from 0 to 1.
 */
export type Table = { size: number; span: number; seat?: number }

/**
 * Builds the C++ program, unless the same one is there. Without fused multiply-add, x86 and Arm round alike.
 * It is written under another name first, for several dishes may be finished at the same time.
 */
export async function compile() {
  const source = 'tools/forge'
  const flags = ['-std=c++20', '-O2', '-ffp-contract=off', '-Wall', '-Wextra', '-Werror', '-pthread']
  const compiler = process.env.CXX ?? 'g++'
  const files = (await readdir(source)).filter((file) => /\.[ch]pp$/.test(file)).sort()
  const mark = createHash('sha256').update([compiler, ...flags].join(' '))
  for (const file of files) mark.update(await readFile(join(source, file)))
  const target = `build/forge-${mark.digest('hex').slice(0, 12)}`
  if (existsSync(target)) return target
  await mkdir('build', { recursive: true })
  const fresh = `${target}.${randomUUID()}`
  await run(compiler, [...flags, '-o', fresh, join(source, 'main.cpp')])
  await rename(fresh, target)
  return target
}
class Writer {
  readonly #parts: Buffer[] = []
  whole(...values: number[]) {
    for (const v of values) this.#parts.push(Buffer.from(Uint32Array.of(v).buffer))
  }
  number(...values: number[]) {
    this.#parts.push(Buffer.from(Float32Array.from(values).buffer))
  }
  data(values: Float32Array | Uint32Array) {
    this.#parts.push(Buffer.from(values.buffer, values.byteOffset, values.byteLength))
  }
  finish = () => Buffer.concat(this.#parts)
}
function describe(job: Writer, { mesh, work, paint, clear, heap }: Body) {
  job.whole(work.clear || clear ? 0 : 1, clear ? 0 : 1)
  job.number(...paint, work.fade ?? 0)
  job.whole(work.relax ?? 0)
  job.number(work.edge ?? 0)
  job.whole(work.rounds ?? 0, RELIEFS.indexOf(work.relief ?? 'none'))
  job.number(work.height ?? 0, work.width ?? 1)
  job.whole(heap ? 1 : 0)
  if (heap) {
    job.number(...heap.middle, ...heap.size, heap.core)
    job.whole(heap.count, heap.keep)
    job.number(heap.length, heap.girth)
    job.whole(heap.sides, heap.rings)
    job.number(...heap.color)
    job.whole(heap.loose)
    job.number(heap.floor, heap.taper)
  }
  job.whole(mesh.points.length / 15, mesh.faces.length / 3)
  job.data(mesh.points)
  job.data(mesh.faces)
}
function top(job: Writer, layer: Laid) {
  job.whole(KINDS.indexOf(layer.kind), layer.into, layer.hosts.length, ...layer.hosts, layer.count)
  job.number(...layer.size, layer.height, layer.run ?? 0, layer.up ?? 0, layer.crown ?? 0)
  job.number(layer.floor ?? -1e5, ...(layer.ring ?? [0, 1e5]))
  job.number(...(layer.thin ?? [1, 1, 1]), ...(layer.deep ?? layer.thin ?? [1, 1, 1]))
}
function send(tool: string, input: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    const child = spawn(tool, { stdio: ['pipe', 'pipe', 'inherit'] })
    const chunks: Buffer[] = []
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error('Forge failed')),
    )
    child.stdin.on('error', () => {})
    child.stdin.end(input)
  })
}
function results(bytes: Buffer, count: number, spots: number) {
  const meshes: Finished[] = []
  let at = 0
  for (let i = 0; i < count; i++) {
    const points = bytes.readUInt32LE(at) * RETURNED
    const corners = bytes.readUInt32LE(at + 4) * 3
    at += 8
    const slice = (length: number) => {
      const part = bytes.buffer.slice(bytes.byteOffset + at, bytes.byteOffset + at + length * 4)
      at += length * 4
      return part
    }
    meshes.push({ points: new Float32Array(slice(points)), faces: new Uint32Array(slice(corners)) })
  }
  const shade = new Float32Array(bytes.buffer.slice(bytes.byteOffset + at, bytes.byteOffset + at + spots * 4))
  if (at + spots * 4 !== bytes.length) throw new Error('Unexpected forge output')
  return { meshes, shade }
}
/** Finishes every part of one food together, since they shade and light each other. */
export async function forge(
  tool: string,
  seed: number,
  bodies: readonly Body[],
  table?: Table,
  layers: readonly Laid[] = [],
) {
  const job = new Writer()
  job.whole(MAGIC, seed, LIGHT.rays, LIGHT.inner)
  job.number(LIGHT.reach)
  job.whole(table?.size ?? 0)
  job.number(table?.span ?? 0, table?.seat ?? 0)
  job.whole(bodies.length)
  for (const body of bodies) describe(job, body)
  job.whole(layers.length)
  for (const layer of layers) top(job, layer)
  return results(await send(tool, job.finish()), bodies.length, (table?.size ?? 0) ** 2)
}
/** A square picture of a dish: colour and roughness in four bytes a spot, and which spots are food. */
export type Skin = { size: number; wet: number; spots: Uint8Array; food: Uint8Array }
/** Says how wet each spot is. Three bytes come back: the film on it, its roughness, and how liquid. */
export async function moisten(tool: string, { size, wet, spots, food }: Skin) {
  const job = new Writer()
  job.whole(SKIN, size)
  job.number(wet)
  const done = await send(tool, Buffer.concat([job.finish(), spots, food]))
  if (done.length !== size * size * 3) throw new Error('Unexpected forge output')
  return done
}

/** How a dish is retouched (retouch.hpp). `gain` holds red, green and blue for its dark, middle and light places. */
export type Touch = {
  seed: number
  depth: number
  fine: number
  broad: number
  fat: number
  gain: readonly (readonly [number, number, number])[]
  colour: number
  contrast: number
}
/** One picture of a dish, and all of its pieces: those that wear it, those with colours in their corners, and the rest. */
export type Garments = {
  size: number
  less: number
  colour: Uint8Array
  bumps: Uint8Array
  shine: Uint8Array
  all: readonly { mesh: Mesh; worn: 'not' | 'sheet' | 'corners' }[]
}
export async function retouch(
  tool: string,
  touch: Touch,
  { size, less, colour, bumps, shine, all }: Garments,
) {
  const job = new Writer()
  job.whole(TOUCH, size, less, touch.seed)
  job.number(
    touch.depth,
    touch.fine,
    touch.broad,
    touch.fat,
    ...touch.gain.flat(),
    touch.colour,
    touch.contrast,
  )
  job.whole(all.length)
  for (const { mesh, worn } of all) {
    job.whole(['not', 'sheet', 'corners'].indexOf(worn), mesh.points.length / 15, mesh.faces.length / 3)
    job.data(mesh.points)
    job.data(mesh.faces)
  }
  const done = await send(tool, Buffer.concat([job.finish(), colour, bumps, shine]))
  let at = 0
  const take = (length: number) => {
    at += length
    return done.subarray(at - length, at)
  }
  const pictures = {
    colour: take(size * size * 3),
    bumps: take(size * size * 3),
    shine: take(less * less * 3),
  }
  const corners = all.map(({ mesh, worn }) => {
    if (worn !== 'corners') return null
    const bytes = take((mesh.points.length / 15) * 12)
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
  })
  if (at !== done.length) throw new Error('Unexpected forge output')
  return { ...pictures, corners }
}
