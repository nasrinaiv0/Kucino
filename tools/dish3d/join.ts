// node tools/dish3d/join.ts [--check] <dish...> : puts packed dishes into the app. Run by join.sh and pack.sh.
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { filesOf, plates, RECORD, readPlates } from '../plates.ts'
import { HERE, QUEUES, queued, READY, ready } from './ready.ts'

const PLATED = 'content/plated'
const [first, ...others] = process.argv.slice(2)
const check = first === '--check'
const dishes = [...(check || !first ? [] : [first]), ...others]
// All of them are looked at before the first one is moved.
const entries = Object.fromEntries(await Promise.all(dishes.map(async (dish) => [dish, await ready(dish)])))
if (!check) {
  const all = Object.entries({ ...(await readPlates(PLATED)), ...entries })
  const sorted = plates.parse(Object.fromEntries(all.sort(([a], [b]) => a.localeCompare(b))))
  for (const dish of dishes) {
    for (const file of Object.values(filesOf(dish))) await rename(join(READY, file), join(PLATED, file))
    await rm(join(READY, `${dish}.json`))
    await rm(join(READY, `${dish}.sheet.jpg`), { force: true })
  }
  await writeFile(join(PLATED, RECORD), `${JSON.stringify(sorted, null, 1)}\n`)
  for (const queue of QUEUES) {
    const file = join(HERE, queue)
    const text = await readFile(file, 'utf8')
    if (!queued(text).some((dish) => dishes.includes(dish))) continue
    const left = text.split('\n').filter((line) => !dishes.includes(line.trim()))
    await writeFile(file, left.join('\n'))
  }
}
for (const [dish, { full, lite }] of Object.entries(entries))
  console.log(
    `${check ? 'ready' : 'joined'}: ${dish}, ${full.triangles} triangles ${(full.bytes / 1e6).toFixed(2)} MB, light ${lite.triangles} triangles ${(lite.bytes / 1e6).toFixed(2)} MB`,
  )
