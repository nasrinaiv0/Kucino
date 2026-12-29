import type { IncomingMessage } from 'node:http'
import { z } from 'zod'
import {
  type Dishes,
  FIXED,
  type Kept,
  type Log,
  type OwnerPerson,
  type OwnerSettings,
  type People,
} from '../../../packages/contracts/owner.ts'
import {
  DEFAULTS,
  readSettings,
  SECTIONS,
  type Section,
  sections,
} from '../../../packages/contracts/settings.ts'
import { address } from '../account/project.ts'
import { body } from '../http.ts'
import type { Named } from '../settings/dishes.ts'
import { StoreError } from '../storage/errors.ts'
import type { OwnerRows } from './rows.ts'

const missing = () => new StoreError(404, 'unavailable')
const cursor = z.tuple([z.string().min(3).max(254), z.uuid()])
const search = z.strictObject({
  starts: z.string().max(254).default(''),
  after: z.string().max(600).optional(),
})
const page = z.strictObject({
  before: z.coerce
    .number()
    .int()
    .positive()
    .max(2 ** 50)
    .optional(),
})
const giving = z.strictObject({ until: z.iso.datetime({ offset: true }).nullable() })
const typed = z.strictObject({ email: address })
const seen = z.int().min(0).max(1_000_000_000)
/** A section holds up to 1,200 dishes by id: more than the usual body, and still bounded. */
const SECTION_BYTES = 30_000

function after(text: string | undefined) {
  if (!text) return null
  try {
    const [email, id] = cursor.parse(JSON.parse(Buffer.from(text, 'base64url').toString('utf8')))
    return { email, id }
  } catch {
    throw new StoreError(400, 'invalid_request')
  }
}
const next = ({ email, id }: OwnerPerson) => Buffer.from(JSON.stringify([email, id])).toString('base64url')
function kept<S extends Section>(
  section: S,
  row?: { value: unknown; revision: number; updated_at: string },
): Kept<S> {
  return {
    value: readSettings({ [section]: row?.value })[section],
    revision: row?.revision ?? 0,
    updatedAt: row?.updated_at ?? null,
  }
}

/**
 * What the owner does once inside. Every answer comes from the database, asked with the owner's
 * own token: this code holds no right of its own and only shapes what goes in and what comes out.
 */
export async function desk(
  rows: OwnerRows,
  req: IncomingMessage,
  url: URL,
  dishes: readonly Named[],
  changed: () => Promise<void>,
): Promise<unknown> {
  const [, , , group = '', id = '', action = '', ...more] = url.pathname.split('/')
  const asked = `${req.method} ${group}${id ? '/:id' : ''}${action ? `/${action}` : ''}`
  const query = Object.fromEntries(url.searchParams)
  if (more.length) throw missing()
  if (asked === 'GET dishes') {
    // The names of dishes are no secret, and still nobody gets an answer here whom the database does not let in.
    await rows.settings()
    return { dishes: [...dishes] } satisfies Dishes
  }
  if (asked === 'GET log') {
    const lines = await rows.log(page.parse(query).before ?? null)
    return { lines, next: lines.length === 50 ? (lines.at(-1)?.id ?? null) : null } satisfies Log
  }
  if (asked === 'GET people') {
    const { starts, after: from } = search.parse(query)
    const people = await rows.people(starts.trim().toLowerCase(), after(from))
    const last = people.at(-1)
    return { people, next: people.length === 50 && last ? next(last) : null } satisfies People
  }
  if (group === 'people' && id) {
    const person = z.uuid().parse(id)
    if (asked === 'GET people/:id') return rows.person(person)
    if (asked === 'PUT people/:id/plan') return rows.give(person, (await body(req, giving)).until)
    if (asked === 'DELETE people/:id/plan') return rows.end(person)
    if (asked === 'POST people/:id/delete') {
      // The address typed once more. The database compares it again with the one it has.
      await rows.remove(person, (await body(req, typed)).email.trim().toLowerCase())
      return { deleted: true }
    }
  }
  if (asked === 'GET settings') {
    const all = await rows.settings()
    const of = <S extends Section>(section: S) =>
      kept(
        section,
        all.find((row) => row.section === section),
      )
    return {
      sections: {
        ...{ parts: of('parts'), limits: of('limits'), dishes: of('dishes') },
        ...{ notice: of('notice'), look: of('look'), plans: of('plans') },
      },
      defaults: DEFAULTS,
      fixed: FIXED,
    } satisfies OwnerSettings
  }
  if (asked === 'PUT settings/:id') {
    const section = SECTIONS.find((one) => one === id)
    if (!section) throw missing()
    // Strict: every key of the section, none besides, each within its bounds. Nothing else is kept.
    const wanted = z.strictObject({ value: sections[section], revision: seen })
    const { value, revision } = await body(req, wanted, SECTION_BYTES)
    if ('hidden' in value) {
      const known = new Set(dishes.map((dish) => dish.id))
      if ([...value.hidden, ...value.premium, ...value.picks].some((dish) => !known.has(dish)))
        throw new StoreError(422, 'unknown_dish')
    }
    const now = await rows.write(section, value, revision)
    // This server shows it at once. Others follow within a minute.
    await changed()
    return { revision: now }
  }
  throw missing()
}
