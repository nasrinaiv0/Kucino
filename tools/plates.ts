/**
 * Dishes in 3D raised from the owner's photographs (tools/plated): what is recorded of each, and
 * how it goes into the build. They stand apart from content/cooked, whose dishes have a recipe.
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import type { Plated } from '../apps/mobile/menu/dishes.ts'
import type { Tier } from '../packages/contracts/scene.ts'
import { toneOfModel } from './tone.ts'

export const RECORD = 'plates.json'
export const TIERS = ['full', 'lite'] as const satisfies readonly Tier[]
export const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const sha256 = z.string().regex(/^[0-9a-f]{64}$/)
const model = z.strictObject({
  sha256,
  bytes: z.int().positive(),
  triangles: z.int().positive(),
  nodes: z.array(z.string().min(1)).min(2),
})
export const plate = z.strictObject({
  /** Digest of the photograph it was raised from, as in content/menu/pictures.json. */
  photo: sha256,
  full: model,
  lite: model,
  still: sha256,
  /** How much wider than tall the dish looks to the camera. */
  shape: z.number().min(0.3).max(4),
  /** The side it is shown from first, in degrees. */
  yaw: z.number().min(-180).max(180),
  /** What rises from it. A visual cue, never a sign that food is safe. */
  air: z.enum(['hot', 'cold']).nullable(),
})
export type Plate = z.infer<typeof plate>
export const plates = z.record(z.string().regex(/^[a-z]+(?:_[a-z]+)*$/), plate)
export const filesOf = (dish: string) => ({
  full: `${dish}.glb`,
  lite: `${dish}-lite.glb`,
  still: `${dish}.webp`,
})
export async function readPlates(directory: string): Promise<Record<string, Plate>> {
  return plates.parse(JSON.parse(await readFile(join(directory, RECORD), 'utf8')))
}

export async function plateLibrary(directory: string, emit: (file: string, data: Buffer) => Promise<string>) {
  const kept = await readPlates(directory)
  return async (dish: string, photo: string | undefined): Promise<Plated | undefined> => {
    const one = kept[dish]
    // A dish whose photograph has changed since goes back to its pictures until it is raised again.
    if (!one || one.photo !== photo) return undefined
    const files = filesOf(dish)
    const publish = async (file: string, expected: string) => {
      const data = await readFile(join(directory, file))
      if (digest(data) !== expected) throw new Error(`${file} does not match its recorded digest`)
      const [name, kind] = file.split('.')
      return { url: await emit(`${name}-3d-${expected.slice(0, 16)}.${kind}`, data), data }
    }
    const [full, lite] = await Promise.all(TIERS.map((tier) => publish(files[tier], one[tier].sha256)))
    const still = await publish(files.still, one.still)
    if (!full || !lite) throw new Error(`Missing model of ${dish}`)
    const ref = (tier: Tier, url: string) => ({ url, sha256: one[tier].sha256, bytes: one[tier].bytes })
    return {
      full: ref('full', full.url),
      lite: ref('lite', lite.url),
      nodes: one.full.nodes,
      still: still.url,
      shape: one.shape,
      tone: await toneOfModel(still.data),
      yaw: one.yaw,
      air: one.air,
    }
  }
}
