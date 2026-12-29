/** Checks how each recipe is shelved in Explore, and adds what its recipe and the planner say. */
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { allergenBook } from '../apps/api/facts.ts'
import { MAINS, SERVED, type Shelving, TYPES } from '../apps/mobile/explore/facets.ts'
import { MEALS } from '../packages/contracts/plan.ts'
import { alcoholOf } from '../packages/domain/alcohol.ts'
import { suitedTo } from '../packages/domain/diet.ts'
import { HALAL, halalOf } from '../packages/domain/halal.ts'
import { dangers } from './menu.ts'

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
const minutes = z.int().positive().nullable()
const published = z.object({
  difficulty: z.enum(['easy', 'medium', 'hard']).nullable(),
  prepMinutes: minutes,
  cookMinutes: minutes,
  ingredients: z.array(
    z.object({
      ingredientId: z.string(),
      name: z.object({ en: z.string() }),
      prep: z.object({ en: z.string() }).nullish(),
    }),
  ),
})
const statuses = z.record(z.string(), z.enum(HALAL))
/** The planner owns this list and checks the rest of it. Explore only reads the meals. */
const suited = z.record(z.string(), z.looseObject({ meals: z.array(z.enum(MEALS)) }))
const read = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8'))

/** Every recipe needs a shelf, or people could never find it by category. */
export async function shelfLibrary(
  file: string,
  recipes: string,
  ids: string[],
  meals = 'content/meals.json',
  halal = 'content/halal.json',
  allergens = 'content/allergens.json',
  danger = 'content/danger.json',
): Promise<Record<string, Shelving>> {
  const all = shelves.parse(await read(file))
  const suits = suited.parse(await read(meals))
  const allowed = statuses.parse(await read(halal))
  const poisonous = dangers.parse(await read(danger))
  const risky = allergenBook.parse(await read(allergens))
  const unknown = Object.keys(all).filter((id) => !ids.includes(id))
  if (unknown.length) throw new Error(`Shelved but not published: ${unknown.join(', ')}`)
  const strays = Object.entries(all).filter(([, { of }]) => of && (!all[of] || all[of].of))
  if (strays.length) throw new Error(`Versions of an unknown dish: ${strays.map(([id]) => id).join(', ')}`)
  const entries = ids.map(async (id) => {
    const shelf = all[id]
    if (!shelf) throw new Error(`Not shelved: ${id}`)
    const { difficulty, prepMinutes, cookMinutes, ingredients } = published.parse(
      await read(`${recipes}/${id}.json`),
    )
    // Someone has to look at each new ingredient: guessing here would put a promise on a dish.
    const contents = ingredients.map(({ ingredientId }) => ingredientId)
    const unread = contents.filter((one) => !allowed[one])
    if (unread.length) throw new Error(`Not in ${halal}: ${unread.join(', ')} of ${id}`)
    // Half a time would make a slow dish look quick, so both parts must be published.
    const time = prepMinutes === null || cookMinutes === null ? null : prepMinutes + cookMinutes
    const alcohol = alcoholOf(
      ingredients.map(({ name, prep }) => ({ food: name.en, how: prep?.en })),
      // No time for cooking means that it is only mixed.
      shelf.type === 'drink' && cookMinutes === null,
    )
    return [
      id,
      {
        ...shelf,
        level: difficulty,
        meals: suits[id]?.meals ?? [],
        minutes: time,
        // The list of foods should say so too. Where it does not, the written line decides.
        halal: alcohol ? null : halalOf(contents, allowed),
        suits: suitedTo(contents, { halal: allowed, allergens: risky }).filter(
          (diet) => diet !== 'halal' || !alcohol,
        ),
        ...(poisonous[id] && { danger: poisonous[id] }),
        ...(alcohol && { alcohol }),
      },
    ] as const
  })
  return Object.fromEntries(await Promise.all(entries))
}
