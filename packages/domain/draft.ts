import { z } from 'zod'
import type { Draft } from '../contracts/draft.ts'
import { amount, local, slug } from './catalog.ts'

const DAY = 24 * 60
/** Pickled for days, some meats are. */
const LONGEST = 7 * DAY
const time = z.int().min(0).max(DAY)
/** Short enough to follow with a hand in the bowl. The owner's book is kept word for word. */
const WORDS = 25
const BOOK_WORDS = 60
const grams = z.number().min(0).max(1000)
const long = ({ en }: { en: string }) => en.split(/\s+/).length
const recipe = z.strictObject({
  id: slug,
  about: local,
  drink: local.nullable(),
  serves: z.int().min(1).max(24),
  minutes: z.union([
    z.strictObject({ prep: time, cook: time, wait: time }),
    z.strictObject({ total: time.min(1), wait: z.int().min(0).max(LONGEST) }),
  ]),
  rest: local.optional(),
  place: local.optional(),
  portion: local.optional(),
  nutrition: z
    .strictObject({
      ...{ energy: z.number().min(1).max(5000), protein: grams, carbs: grams, fat: grams },
      ...{ saturated: grams, fibre: grams },
    })
    .refine(({ fat, saturated }) => saturated <= fat, 'More saturated fat than fat')
    .optional(),
  parts: z
    .array(
      z.strictObject({
        name: local.nullable(),
        lines: z
          .array(
            z.strictObject({
              food: local,
              amount: amount.nullable(),
              also: amount.optional(),
              how: local.optional(),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
  steps: z
    .array(z.strictObject({ text: local, minutes: time.min(1).nullable() }))
    .min(4)
    .max(8),
  safety: local,
  book: z.strictObject({ title: z.string().min(1), page: z.int().min(1) }).optional(),
  checked: z.array(z.strictObject({ url: z.url({ protocol: /^https$/ }), title: z.string().min(1) })),
  unsure: z.string(),
})
const draft = recipe.refine(
  ({ book, steps }) => steps.every(({ text }) => long(text) <= (book ? BOOK_WORDS : WORDS)),
  'A step is too long',
)
/** How long until it is on the table, resting and soaking included. */
export const wholeTime = ({ minutes }: Draft) =>
  minutes.wait + ('total' in minutes ? minutes.total : minutes.prep + minutes.cook)
export const parseDraft = (value: unknown): Draft => draft.parse(value)
