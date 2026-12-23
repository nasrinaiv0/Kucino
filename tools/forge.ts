// Finishes the authored models with the C++ forge: packs grains, rounds facets, raises
// relief and works out how light moves around and through the food.
//   node tools/forge.ts [cooked/adobo ...] [--verify]
import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { type Body, compile, forge } from './forge/engine.ts'
import { close, type Finished, type Mesh, meshOf, open, paintOf, partsOf, RETURNED } from './forge/model.ts'
import { HEAPED, HEAPS, type Heap, workFor } from './forge/recipes.ts'
import { validateUpload } from './validate.ts'

/** The commits that hold the dishes exactly as the Python studio wrote them. */
const AUTHORED = '3a13e9a69b2c6c5a3fd41aedc63cf4a2095f6c2a'
const RESCULPTED = 'd1ac02c8975ca6c1661a81e9b66c0e8c82a4ab25'
const studioOf = (key: string) => (key.startsWith('cooked/sinigang') ? RESCULPTED : AUTHORED)
/** These need most of a 16 GB machine in Blender, so nothing else is sculpted beside them. */
const HEAVY = new Set(['poached_chicken'])
/** Shadow grids: spots along each side, and reach as a share of the food's width. */
const TABLE = { cooked: { size: 64, span: 0.64 }, raw: { size: 40, span: 0.64 } } as const
const run = promisify(execFile)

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
async function finish(tool: string, key: string, source: Buffer) {
  const model = open(source)
  if (model.doc.asset.extras?.forge) throw new Error(`${key} has already been through the forge`)
  const id = key.slice(key.indexOf('/') + 1)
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
  const { meshes, shade } = await forge(tool, seedOf(key), bodies, table)
  if (process.env.DETAIL)
    parts.forEach((part, i) => {
      const [before, after] = [
        meshOf(open(source), part).faces.length / 3,
        (meshes[i]?.faces.length ?? 0) / 3,
      ]
      console.log(' ', part.material.name.padEnd(24), before, '->', after)
    })
  if (raw) centre(meshes)
  const digest = createHash('sha256').update(source).digest('hex')
  return close(model, meshes, { forge: 1, source: digest }, { ...table, values: shade }, raw)
}
const dish = (key: string) =>
  execFileSync('git', ['show', `${studioOf(key)}:content/${key}.glb`], { maxBuffer: 16 * 1024 ** 2 })
/**
 * Sculpts the raw foods afresh, without the studio's own rough shade. Needs a Python with
 * Blender's `bpy` and scipy: name it in PYTHON.
 */
async function sculpt(keys: string[]) {
  const folder = await mkdtemp(join(tmpdir(), 'kucino-raw-'))
  const names = keys.map((key) => key.slice(key.indexOf('/') + 1))
  const build = async (some: string[]) => {
    if (!some.length) return
    const words = ['-B', 'tools/raw/build.py', '--bare', '--out', folder, ...some]
    await run(process.env.PYTHON ?? 'python3', words, { maxBuffer: 64 * 1024 ** 2 })
  }
  const light = names.filter((name) => !HEAVY.has(name))
  for (const name of names) if (HEAVY.has(name)) await build([name])
  await Promise.all([0, 1].map((half) => build(light.filter((_, i) => i % 2 === half))))
  return folder
}

const words = process.argv.slice(2)
const verify = words.includes('--verify')
const asked = words.filter((word) => !word.startsWith('--'))
const keys = (
  await Promise.all(
    ['cooked', 'raw'].map(async (kind) =>
      (
        await readdir(`content/${kind}`)
      )
        .filter((f) => f.endsWith('.glb'))
        .map((f) => `${kind}/${f.slice(0, -4)}`),
    ),
  )
).flat()
const tool = await compile()
const output = process.env.OUTPUT ?? 'content'
let drift = 0
console.log(`Forging on ${availableParallelism()} threads`)
const chosen = keys.filter((k) => !asked.length || asked.includes(k) || asked.includes(k.split('/')[0] ?? ''))
const sculpted = await sculpt(chosen.filter((key) => key.startsWith('raw/')))
for (const key of chosen) {
  const started = performance.now()
  const bytes = await finish(
    tool,
    key,
    key.startsWith('cooked/') ? dish(key) : await readFile(join(sculpted, `${key.slice(4)}.glb`)),
  )
  const { triangles } = await validateUpload(bytes, key.startsWith('cooked/') ? 'cooked' : 'raw')
  const path = `${output}/${key}.glb`
  if (verify) {
    const same = (await readFile(path)).equals(bytes)
    if (!same) drift++
    console.log(key, same ? 'matches' : 'DIFFERS')
    continue
  }
  await mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true })
  await writeFile(path, bytes)
  console.log(
    key,
    triangles,
    'triangles',
    bytes.length,
    'bytes',
    Math.round(performance.now() - started),
    'ms',
  )
}
await rm(sculpted, { recursive: true })
if (drift) throw new Error(`${drift} models differ from a fresh build`)
