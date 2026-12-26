// Finishes the authored models with the C++ forge: packs grains, rounds facets, raises
// relief and works out how light moves around and through the food.
//   node tools/forge.ts [cooked/adobo ...] [--verify]
// SCULPTED names a folder of raw foods sculpted earlier, to skip Blender while tuning the finish.
import { execFile, execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { compile } from './forge/engine.ts'
import { finish } from './forge/finish.ts'
import { meshOf, open, partsOf, SENT } from './forge/model.ts'
import { validateUpload } from './validate.ts'

/** The commits that hold the dishes exactly as the Python studio wrote them. */
const AUTHORED = '3a13e9a69b2c6c5a3fd41aedc63cf4a2095f6c2a'
const RESCULPTED = 'd1ac02c8975ca6c1661a81e9b66c0e8c82a4ab25'
const studioOf = (key: string) => (key.startsWith('cooked/sinigang') ? RESCULPTED : AUTHORED)
/** These need most of a 16 GB machine in Blender, so nothing else is sculpted beside them. */
const HEAVY = new Set(['poached_chicken'])
const run = promisify(execFile)
/** How far a fresh build may sit from the kept one: a hundredth of a millimetre, and a shade. */
const HAIR = { place: 1e-3, other: 4e-3 }

/**
 * Whether two finished models are the same food. Blender's threads can flip the last bit of a
 * sum, so the bytes may differ where nothing a person could see has moved.
 */
function near(kept: Buffer, fresh: Buffer) {
  const [a, b] = [open(kept), open(fresh)]
  const [mine, theirs] = [partsOf(a), partsOf(b)]
  if (mine.length !== theirs.length) return false
  return mine.every((part, i) => {
    const other = theirs[i]
    if (!other || part.material.name !== other.material.name) return false
    const [m, n] = [meshOf(a, part), meshOf(b, other)]
    if (m.points.length !== n.points.length || m.faces.length !== n.faces.length) return false
    if (m.faces.some((corner, k) => corner !== n.faces[k])) return false
    return m.points.every(
      (value, k) => Math.abs(value - (n.points[k] ?? Infinity)) <= (k % SENT < 3 ? HAIR.place : HAIR.other),
    )
  })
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
  const build = async (some: string[], core = 0) => {
    if (!some.length) return
    const words = ['-B', 'tools/raw/build.py', '--bare', '--out', folder, ...some]
    // One processor core each, so the same food comes out the same every time.
    const env = { ...process.env, KUCINO_CORE: String(core) }
    await run(process.env.PYTHON ?? 'python3', words, { maxBuffer: 64 * 1024 ** 2, env })
  }
  const light = names.filter((name) => !HEAVY.has(name))
  for (const name of names) if (HEAVY.has(name)) await build([name])
  await Promise.all(
    [0, 1].map((half) =>
      build(
        light.filter((_, i) => i % 2 === half),
        half,
      ),
    ),
  )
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
const ready = process.env.SCULPTED
const sculpted = ready ?? (await sculpt(chosen.filter((key) => key.startsWith('raw/'))))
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
    const kept = await readFile(path)
    const same = kept.equals(bytes)
    const close = same || near(kept, bytes)
    if (!close) drift++
    console.log(key, same ? 'matches' : close ? 'matches within a hair' : 'DIFFERS')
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
if (!ready) await rm(sculpted, { recursive: true })
if (drift) throw new Error(`${drift} models differ from a fresh build`)
