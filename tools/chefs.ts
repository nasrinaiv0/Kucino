/** Joins each chef's reviewed profile to a licensed portrait for the web build. */
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { type Chef, CUISINES } from '../apps/mobile/chefs/chefs.ts'
import type { Photo } from '../apps/mobile/gallery/photos.ts'

const text = z.string().min(1).max(320)
const name = z.string().min(1).max(60)
const https = z.url({ protocol: /^https$/ })
export const chefProfiles = z.array(
  z.strictObject({
    id: z.string().regex(/^[a-z]+$/),
    name: text,
    country: z.string().regex(/^[A-Z]{2}$/),
    city: text,
    cuisines: z.array(z.enum(CUISINES)).min(1),
    summary: z.strictObject({ en: text, fil: text, it: text }),
    /** Where a reader can check the summary. */
    source: https,
    /** What the chef is known for, in the words it is known by. Left out when nothing is certain. */
    known: z.array(z.strictObject({ name, original: name.optional(), source: https })).optional(),
    /** Dishes on the menu the chef has published a recipe for or cooked on television, and where that is seen. */
    dishes: z
      .array(z.strictObject({ dish: z.string().regex(/^[a-z_]+$/), source: https }))
      .refine((all) => new Set(all.map(({ dish }) => dish)).size === all.length, 'A dish is named twice')
      .optional(),
    /** The part of the portrait that must survive cropping. */
    focus: z.string().regex(/^\d{1,3}% \d{1,3}%$/),
  }),
)

/**
 * A chef without a licensed portrait is left out rather than shown with a stand-in. `menu` is every
 * dish there is. What only an editor needs, such as where a dish was seen, stays out of the app.
 */
export async function chefLibrary(
  file: string,
  portraits: Record<string, Photo[]>,
  menu: readonly string[],
): Promise<Chef[]> {
  const profiles = chefProfiles.parse(JSON.parse(await readFile(file, 'utf8')))
  const strays = profiles.flatMap(({ id, dishes = [] }) =>
    dishes.filter(({ dish }) => !menu.includes(dish)).map(({ dish }) => `${id}: ${dish}`),
  )
  if (strays.length) throw new Error(`Chefs with a dish that is not on the menu: ${strays.join(', ')}`)
  return profiles.flatMap(({ known = [], dishes = [], ...profile }) => {
    const photo = portraits[profile.id]?.[0]
    if (!photo) return []
    return [
      {
        ...profile,
        known: known.map(({ name, source }) => ({ name, source })),
        dishes: dishes.map(({ dish }) => dish),
        photo,
      },
    ]
  })
}
