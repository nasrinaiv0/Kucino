import { z } from 'zod'

/** A sentence a person reads: trimmed, on one line, and never empty. */
const Words = z
  .string()
  .min(2)
  .refine((text) => text === text.trim() && !/[\n\t]| {2}/.test(text), 'one tidy line')
const Version = z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/)

/** A heading, its paragraphs, and a list with what follows it where a list reads better. */
export const Section = z.strictObject({
  heading: Words,
  paragraphs: z.array(Words),
  list: z.array(Words).min(2).optional(),
  after: z.array(Words).min(1).optional(),
})
export type Section = z.infer<typeof Section>

const document = <Id extends string>(id: Id) =>
  z.strictObject({
    id: z.literal(id),
    title: Words,
    /** The day it applies from, and which text of that day it is. New words need a new version. */
    version: Version,
    sections: z
      .array(Section)
      .min(1)
      .refine(
        (all) => all.every((one) => one.paragraphs.length + (one.list?.length ?? 0) > 0),
        'empty section',
      )
      .refine((all) => new Set(all.map((one) => one.heading)).size === all.length, 'heading used twice'),
  })
export type LegalDocument = { id: string; title: string; version: string; sections: Section[] }

/** Everything Kucino says about privacy, terms, erasing and help (content/legal/documents.json). */
export const Documents = z.strictObject({
  privacy: document('privacy'),
  terms: document('terms'),
  delete: document('delete'),
  account: document('account'),
  support: document('support'),
})
export type Documents = z.infer<typeof Documents>

/** Something that ships with Kucino and is not Kucino's own, with the licence it came under. */
export const Licence = z.strictObject({
  name: Words,
  version: z.string(),
  licence: Words,
  /** What Kucino uses it for, in a few words. */
  use: Words,
  /** The whole licence, or for content the notice its licence asks for. */
  text: z.string().min(40),
})
export type Licence = z.infer<typeof Licence>
export const Licences = z.array(Licence).min(1)
