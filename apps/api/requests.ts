import { z } from 'zod'
import { slug, version } from '../../packages/domain/catalog.ts'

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
