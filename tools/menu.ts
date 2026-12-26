/**
 * The owner's picture library: every dish it names, and the pictures of each. Dishes with a
 * recipe show these pictures ahead of their other photos. The rest are listed as coming soon.
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { z } from 'zod'
import { MAINS, TYPES } from '../apps/mobile/explore/facets.ts'
import { AI_IMAGE, type Photo } from '../apps/mobile/gallery/photos.ts'
import type { Picture } from '../apps/mobile/intro/pictures.ts'
import type { Packed, Plated } from '../apps/mobile/menu/dishes.ts'
import { ALLERGENS } from '../packages/contracts/nutrition.ts'
import { STRICT } from '../packages/domain/diet.ts'
import { tile } from './crop.ts'
import { toneOf } from './tone.ts'

/** What each picture of a dish shows, by its number in the library. */
export const SHOTS = { ingredients: 1, above: 2, close: 3, cooking: 4, table: 5 } as const
/** The food itself comes first, and the raw ingredients last. */
export const ORDER = [SHOTS.close, SHOTS.table, SHOTS.above, SHOTS.cooking, SHOTS.ingredients] as const
const LARGEST = 512 * 1024

const shot = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
export type Shot = z.infer<typeof shot>
const id = z.string().regex(/^[a-z]+(?:_[a-z]+)*$/)
const share = z.number().min(0).max(1)
const sha256 = z.string().regex(/^[0-9a-f]{64}$/)
export const dishes = z.record(
  id,
  z
    .strictObject({
      /** The dish's number in the owner's library; those of the European set begin with an e. */
      library: z.string().regex(/^(?:\d{3}[AB]?|e\d{3})$/),
      name: z.string().min(1).max(60),
      country: z
        .array(z.string().regex(/^[A-Z]{2}$/))
        .min(1)
        .max(3),
      /** Null when no kind of dish fits. */
      type: z.enum(TYPES).nullable(),
      main: z.array(z.enum(MAINS)),
      /** The pictures that may be used. Left out, all of them may. */
      shots: z.array(shot).optional(),
      /** Why some pictures are not used. */
      why: z.string().optional(),
    })
    .refine((dish) => !dish.shots === !dish.why, 'Say why pictures are left out'),
)
export type Dishes = z.infer<typeof dishes>
/** The way a picture is packed, told by its first bytes. Every one here is one of these. */
export type Packing = 'webp' | 'avif'
export function packingOf(data: Buffer): Packing | null {
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  return data.toString('ascii', 4, 12) === 'ftypavif' ? 'avif' : null
}
export const pictures = z.record(
  id,
  z.array(
    z.strictObject({
      shot,
      /** Left out for WebP. */
      kind: z.literal('avif').optional(),
      /** Digest of the picture in the library, so a changed one is noticed. */
      from: sha256,
      sha256,
      width: z.int().positive().max(4096),
      height: z.int().positive().max(4096),
      /** Its best part, chosen by eye: across, down, and how much closer. A new picture has none. */
      focus: z.tuple([share, share, z.number().min(1).max(2)]).optional(),
    }),
  ),
)
export type Pictures = z.infer<typeof pictures>
const allergens = z.array(z.enum(ALLERGENS))
/** Null where nobody is sure. A dish is then kept from everyone who asked for that way of eating. */
const maybe = z.boolean().nullable()
/** What a dish without a recipe usually holds: an estimate, still to be checked (review-request.md). */
export const diets = z.record(
  id,
  z.strictObject({ vegetarian: maybe, halal: maybe, contains: allergens, may: allergens }),
)
export const fileOf = (dish: string, number: number, kind: Packing = 'webp') =>
  `${dish.replaceAll('_', '-')}-${number}.${kind}`
/** Named by what is in it, so that a phone never keeps an old one. The small pictures are all WebP. */
function named(file: string, data: Buffer, part = '') {
  const [name, kind] = file.split('.')
  const mark = createHash('sha256').update(data).digest('hex').slice(0, 16)
  return `${name}${part}-${mark}.${part ? 'webp' : kind}`
}
const read = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8'))
export async function records(directory: string) {
  return {
    known: dishes.parse(await read(join(directory, 'dishes.json'))),
    held: pictures.parse(await read(join(directory, 'pictures.json'))),
  }
}

export async function menuLibrary(
  directory: string,
  recipes: readonly string[],
  emit: (file: string, data: Buffer) => Promise<string>,
  /** The dish in 3D, if there is one raised from this photograph. */
  raised: (dish: string, photo: string | undefined) => Promise<Plated | undefined> = async () => undefined,
) {
  const { known, held } = await records(directory)
  const eaten = diets.parse(await read(join(directory, 'diet.json')))
  const stray = [...Object.keys(held), ...Object.keys(eaten)].filter((one) => !known[one])
  if (stray.length) throw new Error(`Pictures or facts of an unknown dish: ${stray.join(', ')}`)
  async function publish(file: string, digest: string) {
    const data = await readFile(join(directory, file))
    if (createHash('sha256').update(data).digest('hex') !== digest)
      throw new Error(`Picture ${file} does not match its recorded digest`)
    if (packingOf(data) !== file.split('.').at(-1) || data.length > LARGEST)
      throw new Error(`Picture ${file} must be a WebP or AVIF of at most ${LARGEST / 1024} KiB`)
    return { url: await emit(named(file, data), data), data }
  }
  const cooked: Record<string, Photo[]> = {}
  const soon: Packed[] = []
  /** Every picture by dish and number, for pages that show a particular one. */
  const all = new Map<string, Picture>()
  for (const [dish, { name, country, type, main, shots }] of Object.entries(known)) {
    const shown = (held[dish] ?? []).filter((one) => !shots || shots.includes(one.shot))
    shown.sort((a, b) => ORDER.indexOf(a.shot) - ORDER.indexOf(b.shot))
    if (!shown.length) continue
    const photos = await Promise.all(
      shown.map(async (one) => {
        const file = fileOf(dish, one.shot, one.kind)
        const large = await publish(file, one.sha256)
        const { width, height } = await sharp(large.data).metadata()
        if (width !== one.width || height !== one.height)
          throw new Error(`Picture ${file} is ${width} by ${height}, not the size recorded`)
        const small = await tile(large.data, one.focus)
        const thumb = await emit(named(file, small, '-tile'), small)
        return { ...one, src: large.url, thumb, tone: await toneOf(small) }
      }),
    )
    for (const one of photos) all.set(`${dish}-${one.shot}`, one)
    if (recipes.includes(dish))
      cooked[dish] = photos.map(({ src, thumb, width, height, tone, focus }) => ({
        ...{ src, thumb, width, height, tone, focus, title: name },
        ...{ author: 'Kucino', license: AI_IMAGE, licenseURL: null, source: null },
      }))
    else
      soon.push({
        ...{ id: dish, name, country, type, main },
        suits: STRICT.filter((diet) => eaten[dish]?.[diet] === true),
        contains: eaten[dish]?.contains ?? [],
        may: eaten[dish]?.may ?? [...ALLERGENS],
        plate: await raised(dish, held[dish]?.find((one) => one.shot === SHOTS.above)?.from),
        shots: photos.map((one) => [
          ...([one.shot, one.src, one.thumb, one.width, one.height, one.tone, one.focus] as const),
        ]),
      })
  }
  return { cooked, soon, all }
}
