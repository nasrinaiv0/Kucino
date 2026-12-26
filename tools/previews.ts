// Renders the stills of the models in build/library.
//   node tools/previews.ts [cooked/adobo raw ...]
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { cameraDefaults } from '../apps/api/media.ts'
import type { Packed } from '../packages/contracts/scene.ts'
import { type Sitting, takeStills } from './stills.ts'

const index: Record<string, Packed> = JSON.parse(await readFile('build/library/index.json', 'utf8'))
const job = process.argv.slice(2)
/** As many pixels as the largest place each is shown in has on a sharp phone. */
const size = Number(process.env.SIZE ?? 1280)
const rawSize = Number(process.env.RAW_SIZE ?? 420)
// Shipped stills are made here, so they match the live view they hand over to.
const output = process.env.OUTPUT ?? 'build/previews'
await mkdir(output, { recursive: true })
const shapes: Record<string, number> = {}
const nameOf = (key: string) => key.slice(key.indexOf('/') + 1)
const sittings = Object.entries(index)
  .filter(([key]) => !job.length || job.includes(key) || job.includes(key.split('/')[0] ?? ''))
  .map(([key, entry]): Sitting => {
    const dish = key.startsWith('cooked/')
    return {
      key,
      file: `build/library/${entry[process.env.LITE ? 'lite' : 'full'].sha256}`,
      dish,
      elevation: Number(process.env.ANGLE ?? (dish ? (cameraDefaults[nameOf(key)] ?? 40) : 43)),
      yaw: Number(process.env.YAW ?? 0),
      size: dish ? size : rawSize,
    }
  })
try {
  for await (const { key, webp, shape } of takeStills(sittings)) {
    const dish = key.startsWith('cooked/')
    if (dish) shapes[nameOf(key)] = shape
    await writeFile(`${output}/${dish ? '' : 'raw_'}${nameOf(key)}.webp`, webp)
    console.log(key, webp.length, 'bytes')
  }
} finally {
  await writeFile(`${output}/shapes.json`, `${JSON.stringify(shapes, null, 2)}\n`)
}
