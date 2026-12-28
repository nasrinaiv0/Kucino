import { z } from 'zod'
import { ALLERGENS } from '../../packages/contracts/nutrition.ts'
import { MEALS, WEEK } from '../../packages/contracts/plan.ts'
import { slug, version } from '../../packages/domain/catalog.ts'
import { DIETS } from '../../packages/domain/diet.ts'

export const served = z.strictObject({
  portions: z.string().max(6).optional(),
  locale: z.enum(['en', 'fil', 'it']).default('en'),
})
export const scale = z.strictObject({ portions: z.string().max(6), locale: z.enum(['en', 'fil', 'it']) })
export const start = scale.extend({ recipeId: slug, version })
export const pin = z.strictObject({ version })
const nonnegative = z.int().min(0).max(86400000)
const revision = z.int().positive()
const timer = { timerId: z.uuid() }
export const update = z.strictObject({
  expectedRevision: revision,
  event: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('step'), stepId: slug }),
    z.strictObject({ kind: z.literal('check'), stepId: slug, done: z.boolean() }),
    z.strictObject({ kind: z.literal('playback'), positionMs: nonnegative }),
    z.strictObject({ kind: z.enum(['pause', 'resume', 'abandon']) }),
    z.strictObject({
      kind: z.literal('timer_start'),
      ...timer,
      stepId: slug,
      label: z.string().trim().min(1).max(80),
      durationMs: nonnegative.min(1000),
      elapsedMs: nonnegative,
      observedAt: z.int().nonnegative().optional(),
    }),
    z.strictObject({
      kind: z.enum(['timer_resume', 'timer_reset']),
      ...timer,
      elapsedMs: nonnegative.optional(),
      observedAt: z.int().nonnegative().optional(),
    }),
    z.strictObject({ kind: z.literal('timer_pause'), ...timer, remainingMs: nonnegative.optional() }),
    z.strictObject({ kind: z.literal('timer_cancel'), ...timer }),
  ]),
})
export const complete = z.strictObject({
  expectedRevision: revision,
  confirmCooked: z.literal(true),
  consumePantry: z.boolean(),
  actualPortions: z.string().max(6),
  notes: z.string().max(500).optional(),
})

/** ₱20 to ₱100,000. */
export const BUDGET = { min: 2000, max: 10_000_000 }
export const PEOPLE = 12
/** The longest list of foods, or of prices, that is read. */
export const LISTED = 200
const people = z.int().min(0).max(PEOPLE)
export const country = z.string().regex(/^[A-Z]{2}$/)
/** Who eats, what they may and like to eat, and what they pay: the same in every request for a plan. */
export const household = {
  budget: z
    .strictObject({ amount_minor: z.int().min(BUDGET.min).max(BUDGET.max), currency: z.literal('PHP') })
    .nullable(),
  adults: people,
  kids: people,
  origin: z.union([z.enum(['auto', 'any']), country]),
  locale: z.enum(['en', 'fil', 'it']),
  avoid: z.array(slug).max(LISTED),
  // One it cannot read is refused: an allergy that was sent must never be dropped in silence.
  allergies: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length),
  // Left out by an app from before this was asked. One it cannot read is refused, as above.
  diet: z.enum(DIETS).default('any'),
  like: z.array(slug).max(LISTED),
  balance: z.boolean(),
  home: z.array(slug).max(LISTED).optional(),
  prices: z
    .record(slug, z.int().min(0).max(BUDGET.max))
    .refine((prices) => Object.keys(prices).length <= LISTED),
  meat: slug.nullable(),
}
export const anybody = ({ adults, kids }: { adults: number; kids: number }) => adults + kids > 0
/** The dishes chosen for a day, by their meal. */
export const menu = z.partialRecord(z.enum(MEALS), slug)
/** A week counts its days from the first. A date has no place in it, so one that is sent is refused. */
export const week = z
  .strictObject({
    ...household,
    days: z.array(menu).min(1).max(WEEK),
    fill: z.array(z.enum(MEALS)).max(MEALS.length),
  })
  .refine(anybody)
