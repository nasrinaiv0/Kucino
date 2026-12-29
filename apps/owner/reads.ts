import { z } from 'zod'
import { DEEDS, type LogLine, type OwnerPerson } from '../../packages/contracts/owner.ts'
import { SOURCES } from '../../packages/contracts/plan-of.ts'
import { sections } from '../../packages/contracts/settings.ts'

/** Every answer of the server is read by one of these. What does not fit counts as no answer. */
const at = z.iso.datetime({ offset: true })
const seen = z.int().min(0)

export const me = z.object({
  step: z.enum(['enrol', 'verify', 'in']),
  email: z.string(),
  until: z.number(),
  setup: z.boolean(),
})
export const enrolment = z.object({ qr: z.string().startsWith('<svg'), secret: z.string().min(1) })
export const person: z.ZodType<OwnerPerson> = z.object({
  id: z.uuid(),
  email: z.string(),
  joined: at,
  lastSeen: at.nullable(),
  owner: z.boolean(),
  plan: z.enum(['free', 'premium']),
  source: z.enum(SOURCES).nullable(),
  until: at.nullable(),
  hearts: seen,
  meals: seen,
})
export const people = z.object({ people: z.array(person), next: z.string().nullable() })
export const deleted = z.object({ deleted: z.literal(true) })
export const left = z.object({ left: z.literal(true) })

const about = { revision: seen, updatedAt: at.nullable() }
export const settings = z.object({
  sections: z.object({
    parts: z.object({ value: sections.parts, ...about }),
    limits: z.object({ value: sections.limits, ...about }),
    dishes: z.object({ value: sections.dishes, ...about }),
    notice: z.object({ value: sections.notice, ...about }),
    look: z.object({ value: sections.look, ...about }),
    plans: z.object({ value: sections.plans, ...about }),
  }),
  fixed: z.array(z.string()),
})
export type SettingsRead = z.output<typeof settings>
export const written = z.object({ revision: seen })
export const dishes = z.object({
  dishes: z.array(z.object({ id: z.string(), name: z.string(), cooked: z.boolean() })),
})
export type Dish = z.output<typeof dishes>['dishes'][number]
const line: z.ZodType<LogLine> = z.object({
  id: z.int(),
  at,
  owner: z.string().nullable(),
  what: z.enum(DEEDS),
  subject: z.string().nullable(),
  person: z.string().nullable(),
  before: z.unknown(),
  after: z.unknown(),
})
export const log = z.object({ lines: z.array(line), next: z.number().nullable() })

export const refusal = z.object({
  code: z.enum([
    ...(['wrong', 'sign_in', 'no_owner', 'second_factor', 'unavailable', 'enrolled', 'bought'] as const),
    ...(['not_enrolled', 'is_owner', 'revision_conflict', 'no_purchase_yet', 'wrong_address'] as const),
    ...(['wrong_time', 'unknown_dish', 'invalid_request', 'too_soon', 'accounts_unavailable'] as const),
  ]),
})
