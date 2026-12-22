/** The photo folder the app is built from, and the only code that changes it. */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { MAX_PHOTOS, type PhotoEntry, photoEntry, photoManifest } from '../../tools/photos.ts'

const FULL_EDGE = 1600
const THUMB_EDGE = 420
const SMALLEST_EDGE = 600
const MAX_FILE = 600 * 1024
const MAX_PIXELS = 60_000_000

export class ShelfError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
export type Credit = Pick<PhotoEntry, 'title' | 'author' | 'license' | 'licenseURL' | 'source'>
type Manifest = Record<string, PhotoEntry[]>

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex')

async function check(input: Buffer) {
  const found = await sharp(input, { limitInputPixels: MAX_PIXELS })
    .metadata()
    .catch(() => null)
  if (!found || !['jpeg', 'png', 'webp'].includes(found.format ?? ''))
    throw new ShelfError(415, 'Use a JPEG, PNG or WebP photo.')
  if (Math.max(found.width ?? 0, found.height ?? 0) < SMALLEST_EDGE)
    throw new ShelfError(422, `This photo is too small. Use one at least ${SMALLEST_EDGE} pixels wide.`)
}

// Re-encoding turns the picture the right way up and drops camera data, including location.
async function encode(input: Buffer, edge: number) {
  for (const quality of [82, 72, 62, 50]) {
    const made = await sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
      .rotate()
      .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true })
      .catch(() => {
        throw new ShelfError(415, 'This photo could not be read.')
      })
    if (made.data.length <= MAX_FILE) return made
  }
  throw new ShelfError(413, 'This photo is too detailed to save. Try a smaller one.')
}

export class Shelf {
  #queue: Promise<unknown> = Promise.resolve()
  // Kept so a removal can be undone while the console is running.
  #removed = new Map<string, { recipe: string; entry: PhotoEntry }>()
  readonly directory: string
  readonly recipes: readonly string[]

  constructor(directory: string, recipes: readonly string[]) {
    this.directory = directory
    this.recipes = recipes
  }

  async read(): Promise<Manifest> {
    const text = await readFile(join(this.directory, 'manifest.json'), 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return '{}'
        throw error
      },
    )
    return photoManifest.parse(JSON.parse(text))
  }

  /** Adds a picture, or puts it where `replace` was. */
  add(recipe: string, input: Buffer, credit: Credit, replace?: string) {
    return this.#change(recipe, async (entries) => {
      const at = replace ? entries.findIndex((entry) => entry.file === replace) : entries.length
      if (at < 0) throw new ShelfError(404, 'That photo is no longer there.')
      if (!replace && entries.length >= MAX_PHOTOS)
        throw new ShelfError(409, `A dish holds ${MAX_PHOTOS} photos at most. Remove one first.`)
      await check(input)
      const full = await encode(input, FULL_EDGE)
      const thumb = await encode(input, THUMB_EDGE)
      const digest = sha256(full.data)
      const stem = `${recipe}-${digest.slice(0, 16)}`
      if (entries.some((entry, i) => i !== at && entry.file === `${stem}.webp`))
        throw new ShelfError(409, 'This photo is already in this dish.')
      const parsed = photoEntry.safeParse({
        ...credit,
        file: `${stem}.webp`,
        sha256: digest,
        thumb: `${stem}-t.webp`,
        thumbSha256: sha256(thumb.data),
        width: full.info.width,
        height: full.info.height,
      })
      if (!parsed.success) throw new ShelfError(400, 'Check the photographer, licence and source link.')
      await mkdir(this.directory, { recursive: true })
      await writeFile(join(this.directory, parsed.data.file), full.data)
      await writeFile(join(this.directory, parsed.data.thumb), thumb.data)
      const next = [...entries]
      const [old] = next.splice(at, replace ? 1 : 0, parsed.data)
      if (old) this.#removed.set(old.file, { recipe, entry: old })
      return next
    })
  }

  /** Sets which pictures a dish shows, in order. Leaving one out removes it; naming it again restores it. */
  arrange(recipe: string, files: readonly string[]) {
    return this.#change(recipe, async (entries) => {
      if (new Set(files).size !== files.length || files.length > MAX_PHOTOS)
        throw new ShelfError(400, 'That order is not valid.')
      const known = new Map(entries.map((entry) => [entry.file, entry]))
      const next = files.map((file) => {
        const removed = this.#removed.get(file)
        const entry = known.get(file) ?? (removed?.recipe === recipe ? removed.entry : undefined)
        if (!entry) throw new ShelfError(409, 'The photos changed. Reload the page.')
        return entry
      })
      for (const entry of entries)
        if (!files.includes(entry.file)) this.#removed.set(entry.file, { recipe, entry })
      return next
    })
  }

  // One change at a time, so two uploads cannot overwrite each other's list.
  #change(recipe: string, apply: (entries: PhotoEntry[]) => Promise<PhotoEntry[]>) {
    if (!this.recipes.includes(recipe)) return Promise.reject(new ShelfError(404, 'Unknown dish.'))
    const run = this.#queue.then(async () => {
      const manifest = await this.read()
      manifest[recipe] = await apply(manifest[recipe] ?? [])
      const target = join(this.directory, 'manifest.json')
      await mkdir(this.directory, { recursive: true })
      await writeFile(`${target}.tmp`, `${JSON.stringify(manifest, null, 1)}\n`)
      await rename(`${target}.tmp`, target)
      return manifest[recipe]
    })
    this.#queue = run.catch(() => undefined)
    return run
  }
}
