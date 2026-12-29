/**
 * What a dish is made of, out of focus behind it (tools/backdrop). A card with a dish in 3D
 * stands on this picture, and melts into the colour of its table.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { z } from 'zod'
import { MINI } from './crop.ts'
import { kept } from './menu.ts'
import { contrastWithWhite } from './tone.ts'

/** Pixels across: at most twice what is shown. The large ones are for the counter, the rest for a grid. */
const WIDTHS = { card: 360 }
const DISH = [
  { width: 480, quality: 74 },
  { width: 760, quality: 66 },
  { width: MINI, quality: 78 },
]
/**
 * A dish in 3D as its cards show it. The still it is made from is several times as large, for the
 * page of the dish, and is not needed before that page opens.
 */
export const cardStills = (dish: string, still: Buffer, emit: Emit, stamp: Stamp) =>
  Promise.all(
    DISH.map(async ({ width, quality }) => {
      const how = { quality, alphaQuality: 80, effort: 6, smartSubsample: true }
      // Made once for a still and these settings, then used again by every later build.
      const image = await kept(
        `card-${width}-${stamp(still)}-${stamp(Buffer.from(JSON.stringify(how)))}`,
        () => sharp(still).resize(width).webp(how).toBuffer(),
      )
      return emit(`card-${dish}-${stamp(image)}.webp`, image)
    }),
  )
type Emit = (file: string, data: Buffer) => Promise<string>
type Stamp = (data: Buffer) => string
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
export async function backdropLibrary(directory: string, emit: Emit, stamp: Stamp) {
  const known = scenes.parse(JSON.parse(await readFile(join(directory, 'scenes.json'), 'utf8')))
  const files = new Set((await readdir(directory)).filter((file) => file.endsWith('.webp')))
  const found = new Map<string, readonly [tone: string, card: string, large: string]>()
  for (const [dish, { table }] of Object.entries(known)) {
    if (!files.has(`${dish}.webp`)) throw new Error(`No picture behind ${dish}`)
    const data = await readFile(join(directory, `${dish}.webp`))
    if (data.length > LARGEST) throw new Error(`The picture behind ${dish} is too heavy`)
    const small = await sharp(data).resize(WIDTHS.card).webp({ quality: 78, effort: 6 }).toBuffer()
    const [card, large] = await Promise.all(
      [small, data].map((image) => emit(`behind-${dish}-${stamp(image)}.webp`, image)),
    )
    if (card && large) found.set(dish, [table, card, large])
  }
  /** `sinigang_beef` is sinigang: only vegetables lie behind it, so every meat shares one picture. */
  return (dish: string) => found.get(dish.split('_')[0] ?? dish)
}
