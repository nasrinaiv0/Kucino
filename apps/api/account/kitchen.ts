import { createHash } from 'node:crypto'
import { z } from 'zod'
import { scaleRecipe } from '../../../packages/calculation/scale.ts'
import type { KeptWeek } from '../../../packages/contracts/account.ts'
import type {
  Bookmark,
  Finish,
  History,
  Progress,
  Scaled,
  Session,
} from '../../../packages/contracts/cooking.ts'
import { slug } from '../../../packages/domain/catalog.ts'
import type { Catalog } from '../catalog.ts'
import * as request from '../requests.ts'
import { StoreError } from '../storage/errors.ts'
import { type Kept, Store } from '../store.ts'
import type { Cooking, Rows } from './rows.ts'

const count = z.int().min(0)
const timer = z.strictObject({
  id: z.uuid(),
  stepId: z.string().max(64),
  label: z.string().max(80),
  state: z.enum(['running', 'paused', 'elapsed', 'canceled']),
  deadline: count.nullable(),
  remainingMs: count,
  durationMs: count,
  generation: count,
})
const hash = z.string().regex(/^[0-9a-f]{64}$/)
/** What is kept beside a cooking's own columns. The recipe is NOT in it: see `Kept` in store.ts. */
const kept = z.strictObject({
  ...{ portions: z.string().max(6), locale: z.enum(['en', 'fil', 'it']) },
  ...{ currentStep: z.string().max(64), completedSteps: z.array(z.string().max(64)).max(200) },
  ...{ timers: z.array(timer).max(32), playbackMs: count, updatedAt: count },
  receipts: z
    .array(
      z.strictObject({
        ...{ operation: z.enum(['start', 'event', 'complete']), key: z.uuid() },
        ...{ hash, revision: z.int().positive(), at: count },
      }),
    )
    .max(60),
  meal: z
    .strictObject({
      ...{ id: z.uuid(), at: count, portions: z.string().max(6), notes: z.string().max(500).nullable() },
      ...{ pantry: z.boolean(), intent: hash },
    })
    .nullable(),
})
/** A week, and one day more for a device on the other side of midnight. */
const DAYS = 8
export const weekDays = z
  .record(z.iso.date(), request.menu)
  .refine((days) => Object.keys(days).length <= DAYS)
const keptDays = z.strictObject({ days: weekDays })

/**
 * The kitchen of a signed-in person. The rules of cooking stay in ONE place, the Store: a cooking
 * is read from the person's row, put into a Store made for this one request, moved there, and
 * written back with its revision. The database refuses a revision that does not follow, so two
 * devices, or two servers, cannot write over each other.
 */
export class Kitchen {
  #rows: Rows
  #catalog: Catalog
  constructor(rows: Rows, catalog: Catalog) {
    this.#rows = rows
    this.#catalog = catalog
  }
  #store() {
    return new Store(':memory:', (_, id, version) => this.#catalog.allowed(id, version))
  }
  /** Puts a row into a Store. A dish that has left the collection, or a row that cannot be read, is not there. */
  #take(store: Store, me: string, row: Cooking) {
    const read = kept.safeParse(row.data)
    if (!read.success || !this.#catalog.allowed(row.recipe_id, row.version)) return false
    const { portions, locale, receipts, meal, ...rest } = read.data
    const snapshot = scaleRecipe(this.#catalog.recipe(row.recipe_id, row.version), portions, locale)
    const { id, revision, state } = row
    try {
      store.take(me, snapshot, { id, revision, state, receipts, meal, ...rest })
      return true
    } catch {
      return false
    }
  }
  #data(session: Session, { id: _, revision: __, state: ___, ...rest }: Kept) {
    const { portions, locale } = session.snapshot
    return { portions, locale, ...rest }
  }

  async bookmarks(_me: string): Promise<Bookmark[]> {
    return (await this.#rows.hearts())
      .filter((row) => this.#catalog.allowed(row.recipe_id, row.version))
      .map((row) => ({ recipeId: row.recipe_id, version: row.version }))
  }
  async bookmark(_me: string, recipeId: string, version: string | null): Promise<void> {
    // It goes into the address of a request, so it has to be the name of a dish and nothing else.
    if (!slug.safeParse(recipeId).success) throw new StoreError(404, 'unavailable')
    if (version === null) return this.#rows.takeHeart(recipeId)
    if (!this.#catalog.allowed(recipeId, version)) throw new StoreError(404, 'unavailable')
    // Pressed again on a second device: nothing changes, so nothing is written.
    if ((await this.#rows.hearts()).some((row) => row.recipe_id === recipeId && row.version === version))
      return
    await this.#rows.giveHeart(recipeId, version, this.#catalog.kin()[recipeId] ?? recipeId, new Date())
  }
  async history(_me: string): Promise<History[]> {
    return (await this.#rows.meals())
      .filter((row) => this.#catalog.allowed(row.recipe_id, row.version))
      .map((row) => ({
        ...{ id: row.id, sessionId: row.session_id, recipeId: row.recipe_id, version: row.version },
        ...{ actualPortions: row.portions, completedAt: Date.parse(row.completed_at) },
      }))
  }
  async active(me: string): Promise<Session[]> {
    const store = this.#store()
    try {
      for (const row of await this.#rows.cookings()) this.#take(store, me, row)
      return store.active(me)
    } finally {
      store.close()
    }
  }
  async get(me: string, id: string): Promise<Session> {
    return this.#move(me, id, (store) => store.get(me, id))
  }
  async start(me: string, key: string, snapshot: Scaled): Promise<Session> {
    // The same key finds the same cooking, whichever server is asked.
    const hex = createHash('sha256').update(`kucino cooking ${me} ${key.toLowerCase()}`).digest('hex')
    const id = [
      hex.slice(0, 8),
      hex.slice(8, 12),
      `4${hex.slice(13, 16)}`,
      `8${hex.slice(17, 20)}`,
      hex.slice(20, 32),
    ].join('-')
    return this.#move(me, id, (store) => store.start(me, key, snapshot, id), true)
  }
  event(me: string, id: string, key: string, expectedRevision: number, event: Progress): Promise<Session> {
    return this.#move(me, id, (store) => store.event(me, id, key, expectedRevision, event))
  }
  complete(me: string, id: string, key: string, expectedRevision: number, finish: Finish): Promise<Session> {
    return this.#move(me, id, (store) => store.complete(me, id, key, expectedRevision, finish))
  }

  #finish(id: string, recipeId: string, meal: NonNullable<Kept['meal']>, data: unknown) {
    const dish = this.#catalog.kin()[recipeId] ?? recipeId
    return this.#rows.finish(id, meal.id, dish, meal.portions, data, new Date(meal.at))
  }

  /** Twice at most: a write that another device was quicker than is looked at once more. */
  async #move(me: string, id: string, command: (store: Store) => Session, begin = false): Promise<Session> {
    if (!z.uuid().safeParse(id).success) throw new StoreError(404, 'unavailable')
    for (const _ of [1, 2]) {
      const row = await this.#rows.cooking(id)
      const store = this.#store()
      try {
        if (row ? !this.#take(store, me, row) : !begin) throw new StoreError(404, 'unavailable')
        const session = command(store)
        const before = row?.revision ?? 0
        if (session.revision === before) return session
        const now = store.keep(me, id)
        const data = this.#data(session, now)
        const { id: recipe_id, version } = session.snapshot.recipe
        const written = now.meal
          ? (await this.#finish(id, recipe_id, now.meal, data)) === now.meal.id
          : await this.#rows.writeCooking({ id, recipe_id, version, state: session.state, data }, before)
        if (written) return session
      } finally {
        store.close()
      }
    }
    throw new StoreError(409, 'revision_conflict')
  }

  async week(): Promise<KeptWeek> {
    const row = await this.#rows.plan()
    const read = keptDays.safeParse(row?.days)
    return { revision: row?.revision ?? 0, days: read.success ? read.data.days : {} }
  }
  async keepWeek({ revision, days }: KeptWeek): Promise<KeptWeek> {
    if (!(await this.#rows.writePlan(revision, { days }))) {
      const now = await this.#rows.plan()
      throw new StoreError(409, 'revision_conflict', now?.revision)
    }
    return { revision: revision + 1, days }
  }
  erase(): Promise<void> {
    return this.#rows.erase()
  }
}
