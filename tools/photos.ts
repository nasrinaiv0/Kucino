/**
 * Loads the reviewed photo manifest for the web build. A photo ships only when its
 * bytes match the recorded digest and its licence allows reuse with credit.
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { z } from 'zod'
import type { Photo } from '../apps/mobile/gallery/photos.ts'
import { toneOf } from './tone.ts'

/** The owner's own pictures have no licence page or source address to link to. */
export const OWN = 'Own photo'
/** Pictures made by an image model for this app. They are always credited as such. */
export const MADE = 'AI image'
const UNSOURCED: readonly string[] = [OWN, MADE]
const name = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/)
const sha256 = z.string().regex(/^[0-9a-f]{64}$/)
const https = z.url({ protocol: /^https$/ })
// Public domain and attribution licences only: no NonCommercial or NoDerivatives.
const license = z
  .string()
  .regex(/^(?:Own photo|AI image|CC0(?: 1\.0)?|Public domain|CC BY(?:-SA)? [1-4]\.\d(?: [a-z]{2})?)$/)
const fields = z.strictObject({
  file: name,
  sha256,
  thumb: name,
  thumbSha256: sha256,
  width: z.int().positive().max(4096),
  height: z.int().positive().max(4096),
  title: z.string().min(1).max(200),
  author: z.string().min(1).max(200),
  license,
  licenseURL: https.nullable(),
  source: https.nullable(),
})
export const photoEntry = fields.refine(
  (photo) => photo.source !== null || UNSOURCED.includes(photo.license),
  {
    message: 'A photo from elsewhere needs its source address',
  },
)
export type PhotoEntry = z.infer<typeof photoEntry>
export const MAX_PHOTOS = 24
export const photoManifest = z.record(z.string().regex(/^[a-z_]+$/), z.array(photoEntry).max(MAX_PHOTOS))

export async function photoLibrary(directory: string, emit: (file: string, data: Buffer) => Promise<string>) {
  const text = await readFile(join(directory, 'manifest.json'), 'utf8').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '{}'
      throw error
    },
  )
  async function publish(file: string, digest: string) {
    const data = await readFile(join(directory, file))
    if (createHash('sha256').update(data).digest('hex') !== digest)
      throw new Error(`Photo ${file} does not match its recorded digest`)
    if (data.toString('ascii', 8, 12) !== 'WEBP' || data.length > 600 * 1024)
      throw new Error(`Photo ${file} must be a WebP of at most 600 KiB`)
    return emit(file.replace('.webp', `-${digest.slice(0, 16)}.webp`), data)
  }
  const library: Record<string, Photo[]> = {}
  for (const [recipe, entries] of Object.entries(photoManifest.parse(JSON.parse(text)))) {
    library[recipe] = []
    for (const { file, sha256: digest, thumb, thumbSha256, ...details } of entries) {
      const { width, height } = await sharp(join(directory, file)).metadata()
      if (width !== details.width || height !== details.height)
        throw new Error(`Photo ${file} is ${width} by ${height}, not the size recorded`)
      library[recipe].push({
        ...details,
        src: await publish(file, digest),
        thumb: await publish(thumb, thumbSha256),
        tone: await toneOf(await readFile(join(directory, thumb))),
      })
    }
  }
  return library
}
