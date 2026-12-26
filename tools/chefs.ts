/** Joins each chef's reviewed profile to a licensed portrait for the web build. */
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { type Chef, CUISINES } from '../apps/mobile/chefs/chefs.ts'
import type { Photo } from '../apps/mobile/gallery/photos.ts'

const text = z.string().min(1).max(320)
export const chefProfiles = z.array(
  z.strictObject({
    id: z.string().regex(/^[a-z]+$/),
    name: text,
    country: z.string().regex(/^[A-Z]{2}$/),
    city: text,
    cuisines: z.array(z.enum(CUISINES)).min(1),
    summary: z.strictObject({ en: text, fil: text, it: text }),
    /** Where a reader can check the summary. */
    source: z.url({ protocol: /^https$/ }),
    /** The part of the portrait that must survive cropping. */
    focus: z.string().regex(/^\d{1,3}% \d{1,3}%$/),
  }),
)

/** A chef without a licensed portrait is left out rather than shown with a stand-in. */
export async function chefLibrary(file: string, portraits: Record<string, Photo[]>): Promise<Chef[]> {
  const profiles = chefProfiles.parse(JSON.parse(await readFile(file, 'utf8')))
  return profiles.flatMap((profile) => {
    const photo = portraits[profile.id]?.[0]
    return photo ? [{ ...profile, photo }] : []
  })
}
