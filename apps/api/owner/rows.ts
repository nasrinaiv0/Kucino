import { z } from 'zod'
import { DEEDS, type LogLine, type OwnerPerson } from '../../../packages/contracts/owner.ts'
import { SOURCES } from '../../../packages/contracts/plan-of.ts'
import { SECTIONS, type Section } from '../../../packages/contracts/settings.ts'
import type { Project } from '../account/project.ts'
import { ask, away } from '../account/wire.ts'
import { StoreError } from '../storage/errors.ts'

const failure = z.object({ code: z.string().max(40), message: z.string().max(200).optional() })
const at = z.iso.datetime({ offset: true })
const person = z
  .object({
    ...{ id: z.uuid(), email: z.string().max(254), joined: at, last_seen: at.nullable() },
    ...{ owner: z.boolean(), plan: z.enum(['free', 'premium']), source: z.enum(SOURCES).nullable() },
    ...{ until: at.nullable(), hearts: z.int().min(0), meals: z.int().min(0) },
  })
  .transform(
    ({ last_seen: lastSeen, id, email, joined, owner, plan, source, until, hearts, meals }): OwnerPerson => ({
      ...{ id, email, joined, lastSeen, owner, plan, source, until, hearts, meals },
    }),
  )
const people = z.array(person).max(50)
const kept = z.array(
  z.object({ section: z.enum(SECTIONS), value: z.unknown(), revision: z.int().min(0), updated_at: at }),
)
const line = z.object({
  ...{ id: z.int().positive(), at, owner: z.string().nullable(), what: z.enum(DEEDS) },
  ...{
    subject: z.string().nullable(),
    person: z.string().nullable(),
    before: z.unknown(),
    after: z.unknown(),
  },
})
/** The database's own words that travel on to the console, each with its status. Nothing else does. */
const SAID: Record<string, readonly string[]> = {
  PT404: ['no_such_person'],
  PT409: ['bought', 'is_owner', 'revision_conflict', 'no_purchase_yet'],
  PT422: ['wrong_address', 'wrong_time'],
}
const NOBODY = ['PGRST301', 'PGRST303', 'PT401']

function refused(body: unknown): StoreError {
  const { code = '', message = '' } = failure.safeParse(body).data ?? {}
  if (NOBODY.includes(code)) return new StoreError(401, 'sign_in')
  // Not on the table of owners, no second factor, signed out: the database does not say which.
  if (code === 'PT403' || code === '42501') return new StoreError(403, 'no_owner')
  const status = Number(code.slice(2))
  if (SAID[code]?.includes(message))
    return new StoreError(status, message === 'no_such_person' ? 'unavailable' : message)
  if (code === 'PT422' || code === '22P02') return new StoreError(422, 'invalid_request')
  return away()
}

/**
 * The owner's calls to the database, with the owner's own token and the publishable key. Each is
 * one function with a fixed shape; the database checks the table of owners and the second factor
 * itself on every one of them (supabase/migrations), whatever this server believes.
 */
export class OwnerRows {
  #project: Project
  #token: string
  constructor(project: Project, token: string) {
    this.#project = project
    this.#token = token
  }
  async #call<T extends z.ZodType>(reads: T, name: string, body: object): Promise<z.output<T>> {
    const answer = await ask(this.#project, `/rest/v1/rpc/${name}`, {
      ...{ method: 'POST', body, token: this.#token },
    })
    if (answer.status >= 400) throw refused(answer.body)
    const read = reads.safeParse(answer.body)
    if (!read.success) throw away()
    return read.data
  }
  async #one(name: string, body: object): Promise<OwnerPerson> {
    const [found] = await this.#call(people, name, body)
    if (!found) throw new StoreError(404, 'unavailable')
    return found
  }
  /** Where this person stands on the table of owners. Asked before the second factor; it opens nothing. */
  known = () => this.#call(z.enum(['seated', 'unseated', 'none']), 'owner_known', {})
  /** Whether this is the set-up code of an owner who has not sat down. A wrong one is counted by the database. */
  begin = (code: string) => this.#call(z.boolean(), 'owner_begin', { code })
  /** Sits the owner down with the authenticator behind this sign-in. Needs the set-up code once more. */
  seat = (code: string) => this.#call(z.boolean(), 'owner_seat', { code })
  people = (starts: string, after: { email: string; id: string } | null) =>
    this.#call(people, 'owner_people', {
      ...{ starts, after_email: after?.email ?? null, after_id: after?.id ?? null },
    })
  person = (id: string) => this.#one('owner_person', { person: id })
  give = (id: string, until: string | null) => this.#one('owner_give_plan', { person: id, ends: until })
  end = (id: string) => this.#one('owner_end_plan', { person: id })
  remove = (id: string, typed: string) =>
    this.#call(z.unknown(), 'owner_delete_person', { person: id, typed }).then(() => undefined)
  settings = () => this.#call(kept, 'owner_settings', {})
  write = (section: Section, value: unknown, seen: number) =>
    this.#call(z.int().positive(), 'owner_write_settings', { section, value, seen })
  log = (before: number | null): Promise<LogLine[]> =>
    this.#call(z.array(line).max(50), 'owner_log', { before_id: before })
}
