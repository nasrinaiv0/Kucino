/**
 * Brings the owner's picture library into the menu. Run it again when more pictures arrive:
 * only new and changed ones are converted, and nothing already here is removed.
 *
 *   node tools/library.ts <folder of the unpacked library>
 */
import { createHash } from 'node:crypto'
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { type Dishes, fileOf, type Pictures, packingOf, records, type Shot } from './menu.ts'

/** The longest side that is kept: a phone with a sharp screen shows about this many pixels. */
const LARGE = 1600
/** Of the shorter side. A phone 390 points wide with a sharp screen shows about this many. */
const LEAST = 750
/** The build takes no picture above 512 KB, so one full of fine detail is packed a little tighter. */
const QUALITIES = [80, 75, 70, 65] as const
const ROOM = 512 * 1024
const MAX_BYTES = 40 * 1024 * 1024
const MAX_PIXELS = 60_000_000
const FOLDER = /^(\d{3}[AB]?|[envk]\d{3})_[a-z0-9_]+$/
const PICTURE = /^0([1-5])_[a-z_]+\.(?:jpg|jpeg|png|webp|avif)$/
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const isShot = (value: number): value is Shot => value >= 1 && value <= 5

type Found = { dish: string; shot: Shot; path: string }
/** What the library holds, and what it does not, told apart by the number of each dish. */
export async function survey(library: string, known: Dishes) {
  const ids = new Map(Object.entries(known).map(([dish, { library: number }]) => [number, dish]))
  const found: Found[] = []
  const unknown: string[] = []
  const seen = new Set<string>()
  for (const folder of (await readdir(library, { withFileTypes: true })).filter((one) => one.isDirectory())) {
    const dish = ids.get(FOLDER.exec(folder.name)?.[1] ?? '')
    if (!dish) {
      unknown.push(folder.name)
      continue
    }
    seen.add(dish)
    for (const file of await readdir(join(library, folder.name))) {
      const shot = Number(PICTURE.exec(file)?.[1])
      if (isShot(shot)) found.push({ dish, shot, path: join(library, folder.name, file) })
      else unknown.push(`${folder.name}/${file}`)
    }
  }
  return { found, unknown, absent: Object.keys(known).filter((dish) => !seen.has(dish)) }
}
/**
 * An AVIF of the right size that carries nothing but its picture is kept as it came: packing it
 * again would cost sharpness and take more room.
 */
async function asItCame(input: Buffer) {
  if (packingOf(input) !== 'avif') return false
  const { width, height, exif, xmp, icc, iptc, orientation } = await sharp(input).metadata()
  const carries = exif ?? xmp ?? icc ?? iptc ?? orientation
  const signed = ['jumb', 'c2pa', 'Exif', 'xmpmeta'].some((mark) => input.includes(mark))
  return !carries && !signed && Math.max(width, height) <= LARGE
}
// Encoding again drops anything the picture carries about where and how it was made.
async function encode(input: Buffer) {
  for (const quality of QUALITIES) {
    const packed = await pack(input, quality)
    if (packed.data.length <= ROOM) return packed
  }
  throw new Error('A picture does not fit in 512 KB')
}
const pack = (input: Buffer, quality: number) =>
  sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
    .rotate()
    .resize({ width: LARGE, height: LARGE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality, effort: 5 })
    .toBuffer({ resolveWithObject: true })
async function bring({ dish, shot, path }: Found, directory: string, held: Pictures) {
  const data = await readFile(path)
  if (data.length > MAX_BYTES) throw new Error(`${path} is larger than 40 MB`)
  const from = digest(data)
  const mine = held[dish] ?? []
  const same = mine.find((one) => one.shot === shot && one.from === from)
  const { width, height } = await sharp(data, { limitInputPixels: MAX_PIXELS }).metadata()
  // One that is kept smaller than it could be is made again.
  if (same && Math.max(same.width, same.height) >= Math.min(LARGE, Math.max(width, height))) return false
  if (Math.min(width, height) < LEAST) throw new Error(`${path} is ${width} by ${height}, which is too small`)
  const kept = await asItCame(data)
  const large = kept ? { data, info: { width, height } } : await encode(data)
  const kind = kept ? ('avif' as const) : undefined
  await writeFile(join(directory, fileOf(dish, shot, kind)), large.data)
  // The same picture packed the other way is not left behind.
  await rm(join(directory, fileOf(dish, shot, kept ? 'webp' : 'avif')), { force: true })
  // A changed picture loses its focus: someone has to look at it again.
  const record = {
    ...{ shot, ...(kind && { kind }), from, sha256: digest(large.data) },
    ...{ width: large.info.width, height: large.info.height },
    ...(same?.focus && { focus: same.focus }),
  }
  held[dish] = [...mine.filter((one) => one.shot !== shot), record].sort((a, b) => a.shot - b.shot)
  return true
}
export async function importLibrary(library: string, directory: string) {
  const { known, held } = await records(directory)
  const { found, unknown, absent } = await survey(library, known)
  // Pictures Kucino has decided not to show stay out of the folder too.
  const wanted = found.filter(({ dish, shot }) => known[dish]?.shots?.includes(shot) ?? true)
  let added = 0
  // Pictures of one dish share a record, so each worker takes whole dishes.
  const queue = [...new Set(wanted.map(({ dish }) => dish))]
  await Promise.all(
    Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
      for (let dish = queue.shift(); dish; dish = queue.shift())
        for (const one of wanted.filter((picture) => picture.dish === dish))
          if (await bring(one, directory, held)) added++
    }),
  )
  const sorted = Object.keys(known).flatMap((dish) => (held[dish] ? [[dish, held[dish]] as const] : []))
  const rows = sorted.map(([dish, list]) => {
    const lines = list.map((one) => `    ${JSON.stringify(one)}`)
    return `  ${JSON.stringify(dish)}: [\n${lines.join(',\n')}\n  ]`
  })
  await writeFile(join(directory, 'pictures.json'), `{\n${rows.join(',\n')}\n}\n`)
  const lacking = found.length
    ? Object.keys(known).flatMap((dish) => {
        const have = new Set(found.filter((one) => one.dish === dish).map(({ shot }) => shot))
        const missing = [1, 2, 3, 4, 5].filter((shot) => isShot(shot) && !have.has(shot))
        return missing.length ? [{ dish, library: known[dish]?.library ?? '', missing }] : []
      })
    : []
  return { added, pictures: found.length, unknown, absent, lacking }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const library = process.argv[2]
  if (!library) throw new Error('Name the folder of the unpacked library')
  const { added, pictures, unknown, absent, lacking } = await importLibrary(library, 'content/menu')
  console.log(`${pictures} pictures in the library, ${added} new or changed`)
  if (unknown.length) console.log(`Not in content/menu/dishes.json: ${unknown.join(', ')}`)
  if (absent.length) console.log(`No folder: ${absent.join(', ')}`)
  for (const { dish, library: number, missing } of lacking)
    console.log(`${number} ${dish}: pictures ${missing.join(', ')} still to come`)
}
