import { z } from 'zod'
import { SOURCES } from '../../../packages/contracts/plan-of.ts'
import { StoreError } from '../storage/errors.ts'
import type { Project } from './project.ts'
import { ask, away } from './wire.ts'

/**
 * A signed-in person's rows, asked for with that person's own token: the database lets nobody
 * reach another's (supabase/migrations). There is no key here that could.
 *
 * Every request has ONE fixed shape, written out below. Nothing a caller sends ever chooses the
 * columns of an answer, a cast, an order or a `Prefer`: only values that were checked before go
 * into a filter or a body. (A caller who shapes the answer can have a finished write undone.)
 */
const failure = z.object({ code: z.string().max(40), message: z.string().max(200).optional() })
const CONFLICTS = ['revision_conflict', 'terminal_conflict']
/**
 * The token is no longer taken (the Data API's own two words for it), the database says the
 * caller is nobody, or the person is gone. Nothing else means that: `401 Invalid API key`, after
 * the owner changed the key, is a mistake in the configuration and signs nobody out.
 */
const NOBODY = ['PGRST301', 'PGRST303', 'PT401', '42501']

/** What a refusal of the database means to the page. Its own words never travel on. */
function refused(body: unknown): StoreError {
  const { code = '', message = '' } = failure.safeParse(body).data ?? {}
  // The page has to begin again.
  if (NOBODY.includes(code)) return new StoreError(401, 'changed_profile')
  if (code === 'PT409') return new StoreError(409, CONFLICTS.find((one) => one === message) ?? 'conflict')
  if (code === '23505') return new StoreError(409, 'conflict')
  if (code === 'PT429') return new StoreError(429, 'rate_limit')
  if (code === 'PT404') return new StoreError(404, 'unavailable')
  if (code === 'PT422' && message === 'too_many') return new StoreError(422, 'too_many')
  if (code === 'PT422' || code === '23514') return new StoreError(422, 'invalid_request')
  return away()
}

const heart = z.object({ recipe_id: z.string(), version: z.string() })
const plan = z.object({ days: z.unknown(), revision: z.int().positive() })
const cooking = z.object({
  id: z.uuid(),
  recipe_id: z.string(),
  version: z.string(),
  state: z.enum(['in_progress', 'paused', 'completed', 'abandoned']),
  revision: z.int().positive(),
  data: z.unknown(),
})
const meal = z.object({
  id: z.uuid(),
  session_id: z.uuid(),
  recipe_id: z.string(),
  version: z.string(),
  portions: z.string(),
  completed_at: z.iso.datetime({ offset: true }),
})
const moment = z.iso.datetime({ offset: true }).transform((text) => Date.parse(text))
const planRow = z.object({
  plan: z.enum(['free', 'premium']),
  source: z.enum(SOURCES).nullable(),
  until: moment.nullable(),
  joined: moment,
})
export type Cooking = z.output<typeof cooking>
const COOKING = 'select=id,recipe_id,version,state,revision,data'
const KEPT = 'return=representation'

export class Rows {
  #project: Project
  #token: string
  #me: string
  constructor(project: Project, token: string, me: string) {
    this.#project = project
    this.#token = token
    this.#me = me
  }
  async #ask<T extends z.ZodType>(
    reads: T,
    path: string,
    method = 'GET',
    body?: unknown,
    prefer?: string,
  ): Promise<z.output<T>> {
    const answer = await ask(this.#project, `/rest/v1/${path}`, { method, body, prefer, token: this.#token })
    if (answer.status >= 300) throw refused(answer.body)
    const read = reads.safeParse(answer.body)
    if (!read.success) throw away()
    return read.data
  }
  /** Every row of mine in a table. The database wants a filter, and this one is always true. */
  #mine(table: string) {
    return `${table}?user_id=eq.${this.#me}`
  }

  hearts() {
    return this.#ask(
      z.array(heart).max(600),
      'hearts?select=recipe_id,version&order=saved_at.desc,recipe_id.asc',
    )
  }
  /** Given anew, or its version changed: either way it is the newest heart. */
  async giveHeart(recipeId: string, version: string, dish: string, at: Date) {
    const row = { recipe_id: recipeId, version, dish, saved_at: at.toISOString() }
    const prefer = 'resolution=merge-duplicates,return=minimal'
    await this.#ask(z.null(), 'hearts?on_conflict=user_id,recipe_id', 'POST', row, prefer)
  }
  async takeHeart(recipeId: string) {
    await this.#ask(z.null(), `${this.#mine('hearts')}&recipe_id=eq.${recipeId}`, 'DELETE')
  }

  async plan() {
    const [row] = await this.#ask(z.array(plan).max(1), 'week_plans?select=days,revision')
    return row ?? null
  }
  /** Whether it was written. It is not when another device wrote meanwhile. */
  async writePlan(before: number, days: unknown): Promise<boolean> {
    const one = z.array(z.object({ revision: z.int() })).max(1)
    try {
      const written = before
        ? await this.#ask(
            one,
            `${this.#mine('week_plans')}&revision=eq.${before}&select=revision`,
            'PATCH',
            { days, revision: before + 1 },
            KEPT,
          )
        : await this.#ask(one, 'week_plans?select=revision', 'POST', { days }, KEPT)
      return written.length === 1
    } catch (error) {
      if (error instanceof StoreError && error.status === 409) return false
      throw error
    }
  }

  cookings() {
    return this.#ask(
      z.array(cooking).max(20),
      `cooking_sessions?${COOKING}&state=in.(in_progress,paused)&order=updated_at.desc,id.asc`,
    )
  }
  async cooking(id: string) {
    const [row] = await this.#ask(z.array(cooking).max(1), `cooking_sessions?${COOKING}&id=eq.${id}`)
    return row ?? null
  }
  /** Whether it was written. Not when it was begun before, or when another device moved it. */
  async writeCooking(row: Omit<Cooking, 'revision'>, before: number): Promise<boolean> {
    const one = z.array(z.object({ revision: z.int() })).max(1)
    const { id, state, data } = row
    try {
      const written = before
        ? await this.#ask(
            one,
            `${this.#mine('cooking_sessions')}&id=eq.${id}&revision=eq.${before}&select=revision`,
            'PATCH',
            { state, data, revision: before + 1 },
            KEPT,
          )
        : await this.#ask(one, 'cooking_sessions?select=revision', 'POST', row, KEPT)
      return written.length === 1
    } catch (error) {
      if (error instanceof StoreError && error.status === 409) return false
      throw error
    }
  }
  /** Finishes a cooking and logs its meal in one step. Answers with the meal that is logged. */
  async finish(session: string, mealId: string, dish: string, portions: string, data: unknown, at: Date) {
    const sent = { session, meal: mealId, dish, portions, data, cooked_at: at.toISOString() }
    const [logged] = await this.#ask(z.array(meal).max(1), 'rpc/finish_cooking', 'POST', sent)
    return logged?.id ?? null
  }
  meals() {
    const shape = 'select=id,session_id,recipe_id,version,portions,completed_at'
    return this.#ask(z.array(meal).max(1000), `cooking_history?${shape}&order=completed_at.desc,id.asc`)
  }

  /** The person's own plan and the day they joined, as the database says them. Nothing: the person is gone. */
  async myPlan() {
    const [row] = await this.#ask(z.array(planRow).max(1), 'rpc/my_plan', 'POST', {})
    return row ?? null
  }

  /** "Erase my data": every row, and the account stays. */
  async erase() {
    for (const table of ['hearts', 'week_plans', 'cooking_history', 'cooking_sessions'])
      await this.#ask(z.null(), this.#mine(table), 'DELETE')
  }
  /** "Delete my account": the person, and with them every row. */
  async deleteAccount() {
    await this.#ask(z.null(), 'rpc/delete_my_account', 'POST', {})
  }
}
