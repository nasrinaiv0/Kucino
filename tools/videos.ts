/** Loads the reviewed video list for the web build and rejects anything malformed. */
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import type { Video } from '../apps/mobile/videos/videos.ts'

const video = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  title: z.string().min(1).max(120),
  channel: z.string().min(1).max(100).nullable(),
})
const list = z.record(z.string().regex(/^[a-z_]+$/), z.array(video).max(6))

export async function videoLibrary(file: string): Promise<Record<string, Video[]>> {
  return list.parse(JSON.parse(await readFile(file, 'utf8')))
}
