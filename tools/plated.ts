// Finishes dishes raised from the owner's photographs: the C++ forge rounds them and works out
// how light moves through and around them, then they are packed for phones and pictured.
//   node tools/plated.ts <folder from tools/plated/make.py> [tonkotsu_ramen ...]
// Ends by writing content/plated/plates.json. What it holds needs an eye on every picture.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { compile } from './forge/engine.ts'
import { finish } from './forge/finish.ts'
import { servings } from './forge/gloss.ts'
import { compile as pack } from './pack.ts'
import { digest, filesOf, type Plate, plate, plates, RECORD, TIERS } from './plates.ts'
import { slim } from './slim.ts'
import { takeStills } from './stills.ts'
import { parseGlb } from './validate.ts'

/** tools/dish3d/pack.sh sets another folder, so that several builders never write the same file. */
const DEST = process.env.PLATED ?? 'content/plated'
const ELEVATION = 40
const STILL = 1280
/** What tools/plated/make.py wrote into the model about where it came from. */
const authored = z.object({
  asset: z.object({
    extras: z.object({
      ...plate.pick({ photo: true, yaw: true, air: true }).shape,
      forge: z.literal(1).optional(),
    }),
  }),
})

const [from, ...asked] = process.argv.slice(2)
if (!from) throw new Error('Name the folder that tools/plated/make.py wrote')
const names = asked.length
  ? asked
  : (await readdir(from)).filter((file) => /^[a-z_]+\.glb$/.test(file)).map((file) => file.slice(0, -4))
await mkdir(DEST, { recursive: true })
/** Read again before each entry, so two halves of the menu can be made side by side. */
const kept = () =>
  readFile(join(DEST, RECORD), 'utf8').then(
    (text) => plates.parse(JSON.parse(text)),
    () => ({}) as Record<string, Plate>,
  )
const tool = await compile()
const plans = await servings()
const made = new Map<string, Omit<Plate, 'still' | 'shape'>>()
for (const dish of names) {
  const source = await readFile(join(from, `${dish}.glb`))
  const { forge, ...extras } = authored.parse(parseGlb(source).json).asset.extras
  // One that has been through a forge already is only packed.
  const finished = forge ? source : await finish(tool, `plated/${dish}`, source, plans[dish] ?? {})
  const result = await pack(await slim(finished), 'cooked', true)
  const files = filesOf(dish)
  const [full, lite] = await Promise.all(
    TIERS.map(async (tier) => {
      const { bytes, triangles, nodes } = result[tier]
      await writeFile(join(DEST, files[tier]), bytes)
      return { sha256: digest(bytes), bytes: bytes.length, triangles, nodes }
    }),
  )
  if (!full || !lite) throw new Error(`Nothing packed for ${dish}`)
  made.set(dish, { ...extras, full, lite })
  console.log(dish, full.triangles, 'triangles,', full.bytes, 'and', lite.bytes, 'bytes')
}
const sittings = [...made].map(([key, { yaw }]) => ({
  ...{ key, yaw, file: join(DEST, filesOf(key).full) },
  ...{ dish: true, elevation: ELEVATION, size: STILL },
}))
for await (const { key, webp, shape } of takeStills(sittings)) {
  const model = made.get(key)
  if (!model) continue
  await writeFile(join(DEST, filesOf(key).still), webp)
  // Written after each one, so a long run can be stopped and gone on with.
  const all = { ...(await kept()), [key]: { ...model, still: digest(webp), shape } }
  const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)))
  await writeFile(join(DEST, RECORD), `${JSON.stringify(plates.parse(sorted), null, 1)}\n`)
  console.log(key, webp.length, 'bytes of still')
}
