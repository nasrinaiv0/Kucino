/** Checks how each recipe is shelved in Explore, and adds its published difficulty. */
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { MAINS, SERVED, type Shelving, TYPES } from '../apps/mobile/explore/facets.ts'

const shelves = z.record(
  z.string().regex(/^[a-z_]+$/),
  z.strictObject({
    type: z.enum(TYPES),
    main: z.array(z.enum(MAINS)).min(1),
    /** Null when the recipe does not say. */
    served: z.enum(SERVED).nullable(),
    special: z.boolean(),
    of: z.string().optional(),
  }),
)
const published = z.object({ difficulty: z.enum(['easy', 'medium', 'hard']).nullable() })

/** Every recipe needs a shelf, or people could never find it by category. */
export async function shelfLibrary(
  file: string,
  recipes: string,
  ids: string[],
): Promise<Record<string, Shelving>> {
  const all = shelves.parse(JSON.parse(await readFile(file, 'utf8')))
  const unknown = Object.keys(all).filter((id) => !ids.includes(id))
  if (unknown.length) throw new Error(`Shelved but not published: ${unknown.join(', ')}`)
  const strays = Object.entries(all).filter(([, { of }]) => of && (!all[of] || all[of].of))
  if (strays.length) throw new Error(`Versions of an unknown dish: ${strays.map(([id]) => id).join(', ')}`)
  const entries = ids.map(async (id) => {
    const shelf = all[id]
    if (!shelf) throw new Error(`Not shelved: ${id}`)
    const { difficulty } = published.parse(JSON.parse(await readFile(`${recipes}/${id}.json`, 'utf8')))
    return [id, { ...shelf, level: difficulty }] as const
  })
  return Object.fromEntries(await Promise.all(entries))
}
