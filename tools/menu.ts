/**
 * The owner's picture library: every dish it names, and the pictures of each. Dishes with a
 * recipe show these pictures ahead of their other photos. The rest are listed as coming soon.
 */
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { z } from 'zod'
import { Drafts, readDrafts, readMenuBook } from '../apps/api/drafts.ts'
import { MAINS, TYPES } from '../apps/mobile/explore/facets.ts'
import { miniOf } from '../apps/mobile/gallery/mini.ts'
import { AI_IMAGE, type Photo } from '../apps/mobile/gallery/photos.ts'
import type { Picture } from '../apps/mobile/intro/pictures.ts'
import type { Book, Places, Region, Shape } from '../apps/mobile/menu/books.ts'
import type { Packed, Plated } from '../apps/mobile/menu/dishes.ts'
import { ALLERGENS } from '../packages/contracts/nutrition.ts'
import { type Dangers, POISONS } from '../packages/domain/danger.ts'
import { STRICT } from '../packages/domain/diet.ts'
import { wholeTime } from '../packages/domain/draft.ts'
import { mini, tile } from './crop.ts'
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
      /** The dish's number in the owner's library. The European set begins with an e, the vegetarian menus with a v, the North American one with an n. */
      library: z.string().regex(/^(?:\d{3}[AB]?|[envk]\d{3})$/),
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
  z.strictObject({
    vegetarian: maybe,
    halal: maybe,
    /** Written by tools/allergy-facts.ts from the recipe. Left out, its recipe has none, or there is no recipe. */
    alcohol: z.enum(['food', 'drink']).optional(),
    contains: allergens,
    may: allergens,
  }),
)
export type Diets = z.infer<typeof diets>
/** Which dishes are poisonous unless an expert prepares them, and through what (packages/domain/danger.ts). */
export const dangers = z.record(id, z.enum(POISONS))
export const fileOf = (dish: string, number: number, kind: Packing = 'webp') =>
  `${dish.replaceAll('_', '-')}-${number}.${kind}`
const digestOf = (data: Buffer) => createHash('sha256').update(data).digest('hex')
/** Named by what is in it, so that a phone never keeps an old one. The small pictures are all WebP. */
function named(file: string, data: Buffer, part = '') {
  const [name, kind] = file.split('.')
  const mark = digestOf(data).slice(0, 16)
  return `${name}${part}-${mark}.${part ? 'webp' : kind}`
}
const cover = z.array(id).min(1).max(4)
const lands = z.array(z.string().regex(/^[A-Z]{2}$/))
const region = z.strictObject({ id, called: lands.min(1).max(2), with: lands, cover: id })
/**
 * The owner's menus. One is a list of its dishes, each region a stretch of it. The other is a book
 * in regions of the same size: a dish has its place there by its number in the library, so new ones find theirs.
 */
export const menus = z.strictObject({
  vegetarian: z.strictObject({
    cover,
    dishes: z.array(id).min(1),
    /** These are parts of the world and the sweets, and the app has names for them. */
    regions: z.array(
      region.extend({ called: lands.max(0), till: z.int().positive() }) satisfies z.ZodType<Region>,
    ),
  }),
  europe: z.strictObject({
    cover,
    numbered: z.string().regex(/^[a-z]$/),
    /** Dishes that have their number from another menu. */
    also: z.record(id, z.int().positive()),
    regions: z.array(region satisfies z.ZodType<Region>),
  }),
})
/** The place of each dish in the menus, and what the app has to know about the menus themselves. */
export function shelved(known: Dishes, { vegetarian, europe }: Partial<z.infer<typeof menus>>) {
  const listed = vegetarian?.dishes ?? []
  const places = new Map<string, Places>()
  for (const [dish, { library }] of Object.entries(known)) {
    const number = europe && library.startsWith(europe.numbered) ? Number(library.slice(1)) : 0
    const own = { europe: europe?.also[dish] ?? number, vegetarian: listed.indexOf(dish) + 1 }
    if (own.europe || own.vegetarian)
      places.set(dish, {
        ...(own.europe && { europe: own.europe }),
        ...(own.vegetarian && { vegetarian: own.vegetarian }),
      })
  }
  const books: Record<Book, Shape> = {
    europe: { cover: europe?.cover ?? [], regions: europe?.regions ?? [] },
    vegetarian: { cover: vegetarian?.cover ?? [], regions: vegetarian?.regions ?? [] },
  }
  return { places, books, named: [...listed, ...Object.keys(europe?.also ?? {})] }
}
const optionalJSON = async (file: string, without: unknown) => (existsSync(file) ? read(file) : without)
/** Cutting a picture is slow and always ends the same, so what was cut before is used again. */
const CUT = '.cache/tiles'
/** Pictures cut by an older rule are cut again. */
const RULE = createHash('sha256')
  .update(readFileSync(new URL('./crop.ts', import.meta.url)))
  .digest('hex')
  .slice(0, 8)
export async function kept(name: string, make: () => Promise<Buffer>) {
  const file = join(CUT, `${RULE}-${name}.webp`)
  const before = await readFile(file).catch(() => null)
  if (before && packingOf(before) === 'webp') return before
  const data = await make()
  await mkdir(CUT, { recursive: true })
  // Moved into place whole, so a build that is stopped never leaves half a picture. Two dishes may
  // share a picture and be cut at the same moment, so each has a name of its own until then.
  const own = `${file}.${randomUUID()}`
  await writeFile(own, data)
  await rename(own, file)
  return data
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
  danger: Dangers = {},
) {
  const { known, held } = await records(directory)
  const eaten = diets.parse(await read(join(directory, 'diet.json')))
  const {
    places,
    books,
    named: listed,
  } = shelved(known, menus.partial().parse(await optionalJSON(join(directory, 'menus.json'), {})))
  const drafts = readDrafts(join(directory, 'recipes'))
  const written = new Map(drafts.map((draft) => [draft.id, wholeTime(draft)]))
  const counted = new Drafts(drafts, readMenuBook(join(directory, 'foods.json')))
  const healthy = (dish: string) => counted.worked(dish)?.health?.score
  const stray = [
    ...Object.keys(held),
    ...Object.keys(eaten),
    ...Object.keys(danger),
    ...listed,
    ...written.keys(),
  ].filter((one) => !known[one] && !(danger[one] && recipes.includes(one)))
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
        const small = await kept(`${one.sha256}-${(one.focus ?? []).join('-')}`, () =>
          tile(large.data, one.focus),
        )
        const thumb = await emit(named(file, small, '-tile'), small)
        // It has the name of the picture it is made from, so the app can work it out (gallery/mini.ts).
        await emit(miniOf(thumb).slice(1), await kept(`${digestOf(small)}-mini`, () => mini(small)))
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
        ...(danger[dish] && { danger: danger[dish] }),
        ...(eaten[dish]?.alcohol && { alcohol: eaten[dish].alcohol }),
        ...(written.has(dish) && { recipe: true as const, minutes: written.get(dish) ?? 0 }),
        ...(healthy(dish) !== undefined && { health: healthy(dish) }),
        ...(places.has(dish) && { places: places.get(dish) ?? {} }),
        plate: await raised(dish, held[dish]?.find((one) => one.shot === SHOTS.above)?.from),
        shots: photos.map((one) => [
          ...([one.shot, one.src, one.thumb, one.width, one.height, one.tone, one.focus] as const),
        ]),
      })
  }
  return { cooked, soon, all, books }
}
