import { createHash, randomUUID } from 'node:crypto'
import type { SQLOutputValue } from 'node:sqlite'
import type {
  Bookmark,
  Finish,
  History,
  Popular,
  Progress,
  Scaled,
  Session,
} from '../../packages/contracts/cooking.ts'
import { openDatabase, write } from './storage/database.ts'
import { StoreError } from './storage/errors.ts'
import { checkOwner, isUuid } from './storage/identity.ts'
import { consume } from './storage/pantry.ts'
import { popular } from './storage/popular.ts'
import { checkFinish, checkSnapshot, progress } from './storage/progress.ts'
import { project, serverClock } from './storage/timers.ts'

export { StoreError }

type Access = (owner: string, id: string, version: string) => boolean
type Row = Record<string, SQLOutputValue>
type Command =
  | { operation: 'start'; snapshot: Scaled }
  | { operation: 'event'; id: string; expectedRevision: number; event: Progress }
  | { operation: 'complete'; id: string; expectedRevision: number; finish: Finish }

// JSON object field order is irrelevant to the identity of a command.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v
    return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  })
}
function hash(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function decode(row: Row): Session {
  const json = String(row.snapshot)
  if (hash(json) !== row.hash) throw new StoreError(500, 'storage_failure')
  return {
    id: String(row.id),
    hash: row.hash,
    revision: Number(row.revision),
    state: row.state as Session['state'],
    snapshot: JSON.parse(json),
    currentStep: String(row.current_step),
    completedSteps: JSON.parse(String(row.completed_steps)),
    timers: JSON.parse(String(row.timers)),
    playbackMs: Number(row.playback_ms),
  }
}

/**
 * A cooking as it is handed to another keeper and taken back: how far it is, the receipts of the
 * commands it has answered, and the meal it ended in. The recipe is not in it. Whoever takes it
 * back brings the recipe from the collection, so a keeper cannot change what a dish is made of.
 */
export type Kept = {
  id: string
  revision: number
  state: Session['state']
  currentStep: string
  completedSteps: string[]
  timers: Session['timers']
  playbackMs: number
  updatedAt: number
  receipts: { operation: Command['operation']; key: string; hash: string; revision: number; at: number }[]
  meal: {
    id: string
    at: number
    portions: string
    notes: string | null
    pantry: boolean
    intent: string
  } | null
}
/** The newest receipts that travel with a cooking. An older repeat meets a revision conflict. */
const RECEIPTS = 40

export class Store {
  #db
  #sql
  #canAccess: Access
  #now: () => number

  constructor(path: string, canAccess: Access, now: () => number = serverClock()) {
    this.#db = openDatabase(path)
    this.#sql = this.#db.createTagStore()
    this.#canAccess = canAccess
    let last = 0
    this.#now = () => {
      last = Math.max(last, now())
      return last
    }
  }
  close() {
    this.#db.close()
  }

  #allowed(owner: string, row: Row) {
    return this.#canAccess(owner, String(row.recipe_id), String(row.version))
  }

  bookmarks(owner: string): Bookmark[] {
    checkOwner(owner)
    return this.#sql
      .all`SELECT recipe_id,version FROM bookmarks WHERE owner=${owner} ORDER BY saved_at DESC,recipe_id`
      .filter((row) => this.#allowed(owner, row))
      .map((row) => ({ recipeId: String(row.recipe_id), version: String(row.version) }))
  }

  bookmark(owner: string, recipeId: string, version: string | null): void {
    checkOwner(owner)
    write(this.#db, () => {
      if (version === null) {
        this.#sql.run`DELETE FROM bookmarks WHERE owner=${owner} AND recipe_id=${recipeId}`
        return
      }
      if (!this.#canAccess(owner, recipeId, version)) throw new StoreError(404, 'unavailable')
      this.#sql
        .run`INSERT INTO bookmarks(owner,recipe_id,version,saved_at) VALUES(${owner},${recipeId},${version},${this.#now()})
    ON CONFLICT(owner,recipe_id) DO UPDATE SET version=excluded.version,saved_at=excluded.saved_at
    WHERE version!=excluded.version`
    })
  }

  /** Numbers of people only. See storage/popular.ts. */
  popular(kin: Record<string, string>): Popular[] {
    return popular(this.#sql, kin)
  }

  /**
   * Everything held for somebody goes when they erase their data, and with it their part of the
   * numbers. The pantry ledger is append-only by design (db/migrations/002-pantry.sql), so a cooking
   * that took from a pantry stays, without its notes. No screen takes from a pantry yet.
   */
  forget(owner: string): void {
    checkOwner(owner)
    write(this.#db, () => {
      this.#sql.run`DELETE FROM bookmarks WHERE owner=${owner}`
      this.#sql.run`DELETE FROM outbox_events WHERE owner=${owner}`
      this.#sql.run`DELETE FROM cooking_events WHERE owner=${owner}`
      this.#sql.run`UPDATE cooking_history SET notes=NULL WHERE owner=${owner}`
      this.#sql.run`DELETE FROM cooking_history WHERE owner=${owner}
    AND session_id NOT IN (SELECT session_id FROM inventory_movements WHERE owner=${owner})`
      this.#sql.run`DELETE FROM cooking_sessions WHERE owner=${owner}
    AND id NOT IN (SELECT session_id FROM cooking_history WHERE owner=${owner})`
    })
  }

  history(owner: string): History[] {
    checkOwner(owner)
    return this.#sql.all`SELECT h.id,h.session_id,h.actual_portions,h.completed_at,s.recipe_id,s.version
   FROM cooking_history h JOIN cooking_sessions s ON s.owner=h.owner AND s.id=h.session_id
   WHERE h.owner=${owner} ORDER BY h.completed_at DESC,h.id`
      .filter((row) => this.#allowed(owner, row))
      .map((row) => ({
        id: String(row.id),
        sessionId: String(row.session_id),
        recipeId: String(row.recipe_id),
        version: String(row.version),
        actualPortions: String(row.actual_portions),
        completedAt: Number(row.completed_at),
      }))
  }

  active(owner: string): Session[] {
    checkOwner(owner)
    const at = this.#now()
    return this.#sql
      .all`SELECT * FROM cooking_sessions WHERE owner=${owner} AND state IN ('in_progress','paused')
   ORDER BY updated_at DESC,id`
      .filter((row) => this.#allowed(owner, row))
      .map((row) => project(decode(row), Math.max(at, Number(row.updated_at))))
  }

  /** Whether this store has ever held the session, even one that may no longer be read. */
  holds(owner: string, id: string) {
    checkOwner(owner)
    return !!this.#sql.get`SELECT 1 FROM cooking_sessions WHERE owner=${owner} AND id=${id}`
  }

  get(owner: string, id: string): Session {
    checkOwner(owner)
    const row = this.#load(owner, id)
    return project(decode(row), Math.max(this.#now(), Number(row.updated_at)))
  }

  #load(owner: string, id: string) {
    const row = this.#sql.get`SELECT * FROM cooking_sessions WHERE owner=${owner} AND id=${id}`
    if (!row || !this.#allowed(owner, row)) throw new StoreError(404, 'unavailable')
    return row
  }

  /** `id` is given by a keeper that must find the cooking again from the key alone. */
  start(owner: string, key: string, snapshot: Scaled, id: string = randomUUID()): Session {
    if (!isUuid(id)) throw new StoreError(400, 'invalid_key')
    return this.#execute(owner, key, { operation: 'start', snapshot }, id)
  }

  keep(owner: string, id: string): Kept {
    checkOwner(owner)
    const row = this.#load(owner, id)
    const session = decode(row)
    const receipts = this.#sql.all`SELECT * FROM cooking_events WHERE owner=${owner} AND session_id=${id}
    ORDER BY operation='start' DESC,revision DESC,occurred_at DESC LIMIT ${RECEIPTS}`
    const meal = this.#sql.get`SELECT * FROM cooking_history WHERE owner=${owner} AND session_id=${id}`
    const { revision, state, currentStep, completedSteps, timers, playbackMs } = session
    return {
      ...{ id, revision, state, currentStep, completedSteps, timers, playbackMs },
      updatedAt: Number(row.updated_at),
      receipts: receipts.map((one) => ({
        operation: one.operation === 'start' ? 'start' : one.operation === 'event' ? 'event' : 'complete',
        key: String(one.event_id),
        hash: String(one.request_hash),
        revision: Number(one.revision),
        at: Number(one.occurred_at),
      })),
      meal: !meal
        ? null
        : {
            id: String(meal.id),
            at: Number(meal.completed_at),
            portions: String(meal.actual_portions),
            notes: meal.notes === null ? null : String(meal.notes),
            pantry: meal.consume_pantry === 1,
            intent: String(meal.intent_hash),
          },
    }
  }

  take(owner: string, snapshot: Scaled, kept: Kept): void {
    checkOwner(owner)
    checkSnapshot(snapshot)
    const { recipe } = snapshot
    const json = canonical(snapshot)
    const { id, meal } = kept
    write(this.#db, () => {
      this.#sql
        .run`INSERT INTO cooking_sessions(owner,id,recipe_id,version,snapshot,hash,revision,state,current_step,completed_steps,timers,playback_ms,updated_at)
    VALUES(${owner},${id},${recipe.id},${recipe.version},${json},${hash(json)},${kept.revision},${kept.state},${kept.currentStep},
    ${JSON.stringify(kept.completedSteps)},${JSON.stringify(kept.timers)},${kept.playbackMs},${kept.updatedAt})`
      for (const one of kept.receipts)
        this.#sql
          .run`INSERT INTO cooking_events(owner,operation,event_id,session_id,request_hash,revision,occurred_at)
    VALUES(${owner},${one.operation},${one.key},${id},${one.hash},${one.revision},${one.at})`
      if (meal)
        this.#sql
          .run`INSERT INTO cooking_history(owner,id,session_id,completed_at,actual_portions,notes,consume_pantry,intent_hash)
    VALUES(${owner},${meal.id},${id},${meal.at},${meal.portions},${meal.notes},${Number(meal.pantry)},${meal.intent})`
    })
  }

  event(owner: string, id: string, key: string, expectedRevision: number, event: Progress): Session {
    return this.#execute(owner, key, { operation: 'event', id, expectedRevision, event })
  }

  complete(owner: string, id: string, key: string, expectedRevision: number, finish: Finish): Session {
    return this.#execute(owner, key, { operation: 'complete', id, expectedRevision, finish })
  }

  #execute(owner: string, key: string, command: Command, id?: string) {
    checkOwner(owner)
    if (!isUuid(key)) throw new StoreError(400, 'invalid_key')
    key = key.toLowerCase()
    return write(this.#db, () => {
      const { operation } = command
      const at = this.#now()
      if (command.operation === 'start') {
        const { id, version } = command.snapshot.recipe
        if (!this.#canAccess(owner, id, version)) throw new StoreError(404, 'unavailable')
        checkSnapshot(command.snapshot)
      }
      const requestHash = hash(canonical(command))
      const receipt = this.#sql.get`SELECT session_id,request_hash FROM cooking_events
    WHERE owner=${owner} AND operation=${operation} AND event_id=${key}`
      if (receipt) {
        const session = this.get(owner, String(receipt.session_id))
        if (receipt.request_hash !== requestHash) throw new StoreError(409, 'idempotency_conflict')
        return session
      }
      const session =
        command.operation === 'start'
          ? this.#insert(owner, key, command.snapshot, at, id ?? randomUUID())
          : this.#update(owner, key, command, at)
      this.#sql
        .run`INSERT INTO cooking_events(owner,operation,event_id,session_id,request_hash,revision,occurred_at)
    VALUES(${owner},${operation},${key},${session.id},${requestHash},${session.revision},${at})`
      return session
    })
  }

  #insert(owner: string, key: string, snapshot: Scaled, at: number, id: string) {
    const { recipe } = snapshot
    const json = canonical(snapshot)
    this.#sql
      .run`INSERT INTO cooking_sessions(owner,id,recipe_id,version,snapshot,hash,revision,state,current_step,completed_steps,timers,playback_ms,updated_at)
    VALUES(${owner},${id},${recipe.id},${recipe.version},${json},${hash(json)},1,'in_progress',${recipe.steps[0]?.id ?? ''},'[]','[]',0,${at})`
    this.#enqueue(owner, key, 'cooking.session.started', id, 1, at)
    return this.get(owner, id)
  }

  #update(owner: string, key: string, command: Exclude<Command, { operation: 'start' }>, at: number) {
    const { id, expectedRevision } = command
    const row = this.#load(owner, id)
    const session = decode(row)
    at = Math.max(at, Number(row.updated_at))
    const intent = command.operation === 'complete' ? hash(canonical(command.finish)) : null
    if (session.state === 'completed' || session.state === 'abandoned') {
      if (
        intent &&
        this.#sql
          .get`SELECT 1 FROM cooking_history WHERE owner=${owner} AND session_id=${id} AND intent_hash=${intent}`
      )
        return session
      throw new StoreError(409, 'terminal_conflict', session.revision)
    }
    if (session.revision !== expectedRevision)
      throw new StoreError(409, 'revision_conflict', session.revision)
    const previous = session.state
    if (command.operation === 'complete') {
      checkFinish(session, command.finish)
      session.state = 'completed'
    } else {
      progress(session, command.event, at)
    }
    if (command.operation === 'complete' || command.event.kind === 'abandon') project(session, at)
    session.revision++
    const result = this.#sql
      .run`UPDATE cooking_sessions SET state=${session.state},revision=${session.revision},updated_at=${at},
    current_step=${session.currentStep},completed_steps=${JSON.stringify(session.completedSteps)},
    timers=${JSON.stringify(session.timers)},playback_ms=${session.playbackMs}
    WHERE owner=${owner} AND id=${id} AND revision=${expectedRevision}`
    if (result.changes !== 1) throw new StoreError(409, 'revision_conflict')
    if (previous !== session.state) {
      const transition = session.state === 'in_progress' ? 'resumed' : session.state
      this.#enqueue(owner, key, `cooking.session.${transition}`, id, session.revision, at)
    }
    if (command.operation === 'complete') {
      const { actualPortions, notes, consumePantry } = command.finish
      const historyId = randomUUID()
      this.#sql
        .run`INSERT INTO cooking_history(owner,id,session_id,completed_at,actual_portions,notes,consume_pantry,intent_hash)
    VALUES(${owner},${historyId},${id},${at},${actualPortions},${notes ?? null},${Number(consumePantry)},${intent})`
      this.#enqueue(owner, key, 'cooking.history.logged', historyId, 1, at)
      if (consumePantry) {
        for (const movementId of consume(this.#sql, owner, session)) {
          this.#enqueue(owner, key, 'pantry.movement.recorded', movementId, 1, at)
        }
      }
    }
    return project(session, at)
  }

  #enqueue(owner: string, key: string, type: string, aggregate: string, revision: number, at: number) {
    this.#sql
      .run`INSERT INTO outbox_events(event_id,owner,event_type,aggregate_id,revision,occurred_at,correlation_id)
   VALUES(${randomUUID()},${owner},${type},${aggregate},${revision},${at},${key})`
  }
}
