import { z } from 'zod'
import type { Draft } from '../contracts/draft.ts'
import { amount, local, slug } from './catalog.ts'

const DAY = 24 * 60
const time = z.int().min(0).max(DAY)
/** Short enough to follow with a hand in the bowl. */
const WORDS = 25
const step = local.refine(({ en }) => en.split(/\s+/).length <= WORDS, 'A step is too long')
const draft = z.strictObject({
  id: slug,
  about: local,
  drink: local,
  serves: z.int().min(1).max(24),
  minutes: z.strictObject({ prep: time, cook: time, wait: time }),
  parts: z
    .array(
      z.strictObject({
        name: local.nullable(),
        lines: z
          .array(z.strictObject({ food: local, amount: amount.nullable(), how: local.optional() }))
          .min(1),
      }),
    )
    .min(1),
  steps: z
    .array(z.strictObject({ text: step, minutes: time.min(1).nullable() }))
    .min(4)
    .max(8),
  safety: local,
  checked: z.array(z.strictObject({ url: z.url({ protocol: /^https$/ }), title: z.string().min(1) })),
  unsure: z.string(),
})
export const parseDraft = (value: unknown): Draft => draft.parse(value)
