/**
 * Dishes that are packed but not yet in the app: `tools/dish3d/ready` holds five files of each, all with its
 * name: the models, the still picture, its entry, and a sheet to judge it by. join.ts puts them into content/plated. So several builders can work without writing one shared file.
 */
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { records, SHOTS } from '../menu.ts'
import { digest, filesOf, type Plate, plate, TIERS } from '../plates.ts'

export const HERE = 'tools/dish3d'
export const READY = join(HERE, 'ready')
export const QUEUES = ['queue-codex.txt', 'queue-codex-vegetarian.txt', 'queue-claude.txt'] as const

/** The dishes of a queue in their order, without its headings. */
export const queued = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
export const waiting = async () =>
  existsSync(READY)
    ? (await readdir(READY)).filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5))
    : []

/** The entry of a packed dish, after its files and its photograph have been compared with what it says. */
export async function ready(dish: string): Promise<Plate> {
  const entry = plate.parse(JSON.parse(await readFile(join(READY, `${dish}.json`), 'utf8')))
  const files = filesOf(dish)
  for (const [file, expected] of [
    ...TIERS.map((tier) => [files[tier], entry[tier].sha256] as const),
    [files.still, entry.still] as const,
  ])
    if (digest(await readFile(join(READY, file))) !== expected)
      throw new Error(`${file} is not the one that ${dish}.json describes. Run pack.sh again`)
  const { held } = await records('content/menu')
  if (entry.photo !== held[dish]?.find(({ shot }) => shot === SHOTS.above)?.from)
    throw new Error(`${dish} was built from another photograph than the one in content/menu`)
  if (entry.lite.triangles >= entry.full.triangles || entry.lite.bytes >= entry.full.bytes)
    throw new Error(`The light model of ${dish} is not lighter`)
  if (!entry.full.nodes.some((node) => node.startsWith('vessel'))) throw new Error(`${dish} has no vessel`)
  return entry
}
