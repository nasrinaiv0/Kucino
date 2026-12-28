import type { Bookmark, Finish, Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'
import { authorize, type Profile, RecoveryClock, restoreTime } from './offline/clock.ts'
import { type Action, enqueue, prepare, problem, type Submit, terminal, visible } from './offline/queue.ts'
import { type State, Vault } from './offline/vault.ts'

export type { Profile, Submit }

const lookup = (state: State, id: string) => state.drafts.find((d) => d.view.id === id)
const active = (s: Session) => s.state === 'paused' || s.state === 'in_progress'
function statusOf(error: unknown) {
  return error instanceof Object && 'status' in error && typeof error.status === 'number' ? error.status : 0
}

function removeEdition(state: State, id: string, version: string) {
  const matches = (r: { id: string; version: string }) => r.id === id && r.version === version
  state.drafts = state.drafts.filter((d) => !matches(d.view.snapshot.recipe))
  state.values = state.values.filter(([key, value]) => {
    if (!key.startsWith('detail.')) return true
    const recipe = (value as Scaled)?.recipe
    return recipe
      ? !matches(recipe)
      : !['en', 'it', 'fil'].some((locale) => key.startsWith(['detail', id, version, locale, ''].join('.')))
  })
  for (const entry of state.values) {
    if (entry[0] === 'cards') entry[1] = (entry[1] as RecipeCard[]).filter((card) => !matches(card))
    if (entry[0] === 'saved')
      entry[1] = (entry[1] as Bookmark[]).filter(
        (bookmark) => bookmark.recipeId !== id || bookmark.version !== version,
      )
  }
}

export class Offline {
  readonly account: string
  readonly persistent: boolean
  #vault: Vault
  #submit: Submit
  #generation: string
  #clock: RecoveryClock
  #tail = Promise.resolve()

  private constructor(vault: Vault, state: State, submit: Submit, now: number) {
    this.account = state.grant.account
    this.persistent = vault.persistent
    this.#generation = state.generation
    this.#vault = vault
    this.#submit = submit
    this.#clock = new RecoveryClock(now)
    this.#clock.uncertain = state.uncertain
  }

  static async open(profile: Profile | null, submit: Submit): Promise<Offline | null> {
    const vault = await Vault.open()
    if (!profile) {
      if (!vault.persistent) return null
      const state = await vault.read()
      if (!state) return null
      const now = restoreTime(state.grant)
      return now === null ? null : new Offline(vault, state, submit, now)
    }
    const grant = authorize(profile)
    if (!grant) return null
    const state = await vault.change<State>((previous) => {
      const current =
        previous?.grant.account === grant.account
          ? { ...previous, grant, uncertain: false }
          : { grant, generation: crypto.randomUUID(), drafts: [], values: [], uncertain: false }
      return [current, current]
    })
    return new Offline(vault, state, submit, grant.serverNow)
  }

  static clear() {
    return Vault.clear()
  }
  forget() {
    // A rejected stale tab must never clear a replacement profile.
    return this.#vault.change((state) => [state?.generation === this.#generation ? null : state, undefined])
  }
  now() {
    return this.#clock.time()
  }
  uncertain() {
    this.now()
    return this.#clock.uncertain
  }

  #authorize(state: State | null) {
    if (
      !state ||
      state.generation !== this.#generation ||
      state.grant.account !== this.account ||
      this.now() >= state.grant.until
    ) {
      throw problem(401, 'offline_expired')
    }
    return state
  }

  async #read() {
    return this.#authorize(await this.#vault.read())
  }

  #write<T>(edit: (state: State) => T) {
    return this.#vault.change<T>((value) => {
      const state = this.#authorize(value)
      const result = edit(state)
      state.uncertain ||= this.uncertain()
      return [state, result]
    })
  }

  #serial<T>(operation: () => Promise<T>) {
    const next = this.#tail.then(operation)
    this.#tail = next.then(
      () => {},
      () => {},
    )
    return next
  }

  async set<T>(key: string, value: T): Promise<void> {
    if (!key || key.length > 256) throw problem(400, 'offline_key')
    const copy = structuredClone(value)
    await this.#write((state) => {
      state.values = state.values.filter(([name]) => key !== name)
      if (copy !== undefined) state.values.unshift([key, copy])
      if (state.values.length > 64) throw problem(507, 'offline_full')
    })
  }

  async get<T>(key: string): Promise<T | undefined> {
    const state = await this.#read()
    return state.values.find(([name]) => name === key)?.[1] as T | undefined
  }

  /** What is kept here about the person, for the copy of their data. Of recipes only which, not their text. */
  async held() {
    const { values, drafts } = await this.#read()
    const value = (key: string) => values.find(([name]) => name === key)?.[1]
    return {
      hearts: value('saved'),
      plan: value('plan'),
      week: value('week'),
      cooking: drafts.map((draft) => visible(draft, this.now())),
      unsent: drafts.reduce((sum, draft) => sum + draft.queue.length, 0),
      recipes: values.map(([name]) => name).filter((name) => /^(detail|menu)\./.test(name)),
    }
  }

  retire(id: string, version: string) {
    return this.#write((state) => removeEdition(state, id, version))
  }
  async sessions() {
    const { drafts } = await this.#read()
    return drafts.map((draft) => visible(draft, this.now()))
  }
  async pending() {
    return (await this.#read()).drafts.reduce((sum, d) => sum + d.queue.length, 0)
  }
  async conflicts() {
    return (await this.#read()).drafts.filter((d) => d.conflict).map((d) => d.view.id)
  }
  async pendingTerminal(id: string) {
    return terminal(lookup(await this.#read(), id))
  }
  async recoverable(id: string): Promise<Finish | null> {
    const action = lookup(await this.#read(), id)?.queue.at(-1)?.action
    return action && !('kind' in action) ? action : null
  }

  remember(session: Session, discardLocal = false): Promise<Session> {
    const server = structuredClone(session)
    return this.#serial(() =>
      this.#write((state) => {
        const previous = lookup(state, server.id)
        if (previous) {
          if (previous.view.hash !== server.hash) throw problem(409, 'snapshot_conflict')
          const confirmed = previous.queue[0]?.revision ?? previous.view.revision
          if (confirmed > server.revision || (!discardLocal && previous.queue.length))
            return visible(previous, this.now())
          state.drafts = state.drafts.filter((d) => d !== previous)
        }
        if (active(server)) {
          if (state.drafts.length >= 12) {
            const evict = state.drafts.findLastIndex((d) => !d.queue.length)
            if (evict < 0) throw problem(507, 'offline_full')
            state.drafts.splice(evict, 1)
          }
          state.drafts.unshift({ view: server, queue: [] })
        }
        return server
      }),
    )
  }

  apply(session: Session, action: Action): Promise<Session> {
    const { id, revision, hash } = session
    const copy = structuredClone(action)
    return this.#serial(async () => {
      const pending = await this.#write((state) => {
        const draft = lookup(state, id)
        if (!draft || draft.view.revision !== revision || draft.view.hash !== hash)
          throw problem(409, 'revision_conflict')
        enqueue(draft, copy, this.now())
        return visible(draft, this.now())
      })
      return (await this.#flush(id)) ?? pending
    })
  }

  sync(): Promise<void> {
    return this.#serial(async () => {
      const { drafts } = await this.#read()
      let conflict: unknown
      for (const draft of drafts) {
        if (!draft.queue.length) continue
        try {
          await this.#flush(draft.view.id)
        } catch (error) {
          if ([404, 410].includes(statusOf(error))) continue
          if (![409, 422].includes(statusOf(error))) throw error
          conflict ??= error
        }
      }
      if (conflict) throw conflict
    })
  }

  async #flush(id: string): Promise<Session | undefined> {
    if (globalThis.navigator?.onLine === false) return
    while (true) {
      const command = await this.#write((state) => {
        const draft = lookup(state, id)
        if (draft?.conflict) throw problem(draft.conflict, 'review_pending')
        return draft && prepare(draft, this.now())
      })
      if (!command) return
      let server: Session
      try {
        server = await this.#submit(id, command.key, command.revision, structuredClone(command.action))
      } catch (error) {
        const status = statusOf(error)
        if ([404, 410].includes(status)) {
          await this.#write((state) => {
            const draft = lookup(state, id)
            if (draft?.queue[0]?.key !== command.key) return
            const recipe = draft.view.snapshot.recipe
            removeEdition(state, recipe.id, recipe.version)
          })
          throw error
        }
        if ([401, 403].includes(status)) {
          await this.forget()
          throw error
        }
        if (status >= 400 && status < 500) {
          if (![408, 425, 429].includes(status)) {
            await this.#write((state) => {
              const draft = lookup(state, id)
              if (draft?.queue[0]?.key === command.key) draft.conflict = status
            })
          }
          throw error
        }
        return
      }
      const outcome = await this.#write((state) => {
        const draft = lookup(state, id)
        if (!draft || draft.queue[0]?.key !== command.key) return 'superseded'
        const terminalIntent = terminal(draft)
        const more = draft.queue.length > 1
        if (
          server.id !== id ||
          server.hash !== draft.view.hash ||
          server.revision <= command.revision ||
          (more && (server.revision !== command.revision + 1 || !active(server))) ||
          (!more && terminalIntent === 'finish' && server.state !== 'completed') ||
          (!more && terminalIntent === 'abandon' && server.state !== 'abandoned')
        ) {
          draft.conflict = 409
          return 'conflict'
        }
        draft.queue.shift()
        if (more) return 'next'
        if (active(server)) draft.view = server
        else state.drafts = state.drafts.filter((item) => item !== draft)
        return 'done'
      })
      if (outcome === 'conflict' || outcome === 'superseded') throw problem(409, 'revision_conflict')
      if (outcome === 'done') return server
    }
  }
}
