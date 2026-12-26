/**
 * What a dish is made of, out of focus behind it (tools/backdrop). A card with a dish in 3D
 * stands on this picture, and melts into the colour of its table.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { contrastWithWhite } from './tone.ts'

/** For one card on a phone, so that the pictures behind the dishes never cost more than the dishes. */
const LARGEST = 25_000
/** White words stand on the table's colour. Above the 4.5 rule, as some of the picture shows there. */
const CONTRAST = 7
const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))
const scenes = z.record(
  z.string().regex(/^[a-z]+$/),
  z.object({
    table: z
      .string()
      .regex(/^#[0-9a-f]{6}$/)
      .refine((hex) => contrastWithWhite(channels(hex)) >= CONTRAST, 'Too light for white words'),
  }),
)
export async function backdropLibrary(
  directory: string,
  emit: (file: string, data: Buffer) => Promise<string>,
  stamp: (data: Buffer) => string,
) {
  const kept = scenes.parse(JSON.parse(await readFile(join(directory, 'scenes.json'), 'utf8')))
  const files = new Set((await readdir(directory)).filter((file) => file.endsWith('.webp')))
  const found = new Map<string, readonly [tone: string, url: string]>()
  for (const [dish, { table }] of Object.entries(kept)) {
    if (!files.has(`${dish}.webp`)) throw new Error(`No picture behind ${dish}`)
    const data = await readFile(join(directory, `${dish}.webp`))
    if (data.length > LARGEST) throw new Error(`The picture behind ${dish} is too heavy`)
    found.set(dish, [table, await emit(`behind-${dish}-${stamp(data)}.webp`, data)])
  }
  /** `sinigang_beef` is sinigang: only vegetables lie behind it, so every meat shares one picture. */
  return (dish: string) => found.get(dish.split('_')[0] ?? dish)
}
