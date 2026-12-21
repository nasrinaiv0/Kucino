import type {
  Bookmark,
  Finish,
  History,
  Locale,
  Progress,
  Scaled,
  Session,
} from '../../packages/contracts/cooking.ts'
import type { RecipeCard, SnapshotMeta } from '../../packages/contracts/scene.ts'
import { Offline } from './offline.ts'
import { language } from './ui.ts'

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}
export async function request<T>(path: string, method = 'GET', value?: object, key?: string): Promise<T> {
  const timeout = new AbortController()
  const handle = window.setTimeout(() => timeout.abort(), 10000)
  try {
    const headers: Record<string, string> = { 'X-Kucino': 'recipe' }
    if (value) headers['Content-Type'] = 'application/json'
    if (key) headers['Idempotency-Key'] = key
    const res = await fetch(`/v1/${path}`, {
      method,
      headers,
      body: value ? JSON.stringify(value) : undefined,
      signal: timeout.signal,
      cache: 'no-store',
      redirect: 'error',
      mode: 'same-origin',
      credentials: 'same-origin',
    })
    if (!res.ok)
      throw new ApiError(res.status, String((await res.json().catch(() => ({}))).code ?? 'failure'))
    return res.json()
  } finally {
    clearTimeout(handle)
  }
}
const sessions = 'cooking-sessions'
async function submit(id: string, key: string, revision: number, action: Progress | Finish) {
  const finish = 'confirmCooked' in action
  const body = finish
    ? { ...action, expectedRevision: revision }
    : { event: action, expectedRevision: revision }
  return request<Session>(`${sessions}/${id}${finish ? '/complete' : '/events'}`, 'POST', body, key)
}
const pathFor = (card: RecipeCard) => `recipes/${card.id}/versions/${card.version}`
function byRevision(sessions: Session[], entry: Session) {
  return [entry, ...sessions.filter((s) => s.id !== entry.id)].filter(
    (s) => s.state === 'paused' || s.state === 'in_progress',
  )
}

export class Kitchen {
  cards: RecipeCard[] = []
  saved: Bookmark[] = []
  history: History[] = []
  active: Session[] = []
  recovery: Offline | null = null
  disconnected = false
  denied = false
  #account = ''
  #expires = 0
  #inFlight: Promise<void> | null = null
  #submit: Map<string, string> = new Map()
  #listeners = new Set<() => void>()
  #notify() {
    for (const cb of this.#listeners) cb()
  }
  listen(cb: () => void) {
    this.#listeners.add(cb)
    return () => this.#listeners.delete(cb)
  }
  now() {
    return this.recovery?.now() ?? Date.now()
  }
  async #cache<T>(key: string, value: T) {
    if (!this.recovery) return
    try {
      await this.recovery.set(key, value)
    } catch {
      this.#notify()
    }
  }
  async #read<T>(key: string) {
    return this.recovery?.get<T>(key)
  }
  async #load() {
    let profile: SnapshotMeta | null = null
    try {
      profile = await request<SnapshotMeta>('demo', 'POST', {})
      if (this.#account && this.#account !== profile.account) {
        await this.purge()
        throw new ApiError(401, 'changed_profile')
      }
      this.#account = profile.account
      this.cards = profile.cards
      this.disconnected = false
    } catch (e) {
      if (e instanceof ApiError) throw e
      this.disconnected = true
    }
    if (!this.recovery || profile) {
      this.recovery = await Offline.open(profile, submit)
    }
    if (profile) {
      await this.#cache('cards', profile.cards)
      await this.#cache('expiry', profile.until)
    } else {
      this.cards = (await this.#read<RecipeCard[]>('cards')) ?? []
      this.#account = this.recovery?.account ?? ''
      this.saved = (await this.#read<Bookmark[]>('saved')) ?? []
      if (!this.cards.length) throw new ApiError(503, 'offline')
    }
    const until = profile?.until ?? (await this.#read<number>('expiry'))
    if (until) {
      clearTimeout(this.#expires)
      this.#expires = window.setTimeout(
        () => {
          location.reload()
        },
        Math.max(0, until - this.now()),
      )
    }
    this.active = (await this.recovery?.sessions()) ?? []
  }
  async init() {
    await this.#load()
    if (!this.disconnected) void this.refresh()
  }
  async reconnect() {
    if (this.#inFlight) return this.#inFlight
    this.#inFlight = (async () => {
      await this.#load()
      await this.refresh()
      this.#notify()
    })().finally(() => {
      this.#inFlight = null
    })
    return this.#inFlight
  }
  async refresh() {
    if (this.disconnected) return
    try {
      await this.recovery?.sync().catch((e) => {
        if (e.status !== 409) throw e
      })
      const [saved, history, active] = await Promise.all([
        request<Bookmark[]>('me/bookmarks'),
        request<History[]>('me/cooking-history'),
        request<Session[]>(sessions),
      ])
      this.saved = saved
      this.history = history
      await this.#cache('saved', saved)
      let live = active
      if (this.recovery) {
        for (const session of active) await this.recovery.remember(session)
        const local = await this.recovery.sessions()
        if (!(await this.recovery.pending())) {
          for (const old of local) {
            if (!active.some((s) => s.id === old.id)) {
              const remote = await request<Session>(`${sessions}/${old.id}`)
              await this.recovery.remember(remote)
            }
          }
        }
        live = await this.recovery.sessions()
      }
      this.active = live
    } catch (e) {
      if (e instanceof ApiError && [401, 403, 410].includes(e.status)) await this.purge()
      else if (!(e instanceof ApiError)) this.disconnected = true
    }
    this.#notify()
  }
  async purge() {
    clearTimeout(this.#expires)
    this.cards = []
    this.active = []
    this.saved = []
    this.history = []
    this.recovery = null
    this.denied = true
    await Offline.clear()
    this.#notify()
  }
  async leave() {
    try {
      await request('demo', 'DELETE')
    } finally {
      await this.purge()
    }
  }
  async detail(card: RecipeCard, portions?: string, locale: Locale = language) {
    const path = pathFor(card)
    const url = `${path}?locale=${locale}${portions ? `&portions=${encodeURIComponent(portions)}` : ''}`
    const key = ['detail', card.id, card.version, locale, portions ?? 'base'].join('.')
    try {
      if (this.disconnected || !navigator.onLine) throw new TypeError('offline')
      const data = await request<Scaled>(url)
      if (data.recipe.id !== card.id || data.recipe.version !== card.version || data.locale !== locale)
        throw new ApiError(409, 'edition')
      await this.#cache(key, data)
      return data
    } catch (e) {
      if (e instanceof ApiError) {
        if ([401, 403, 404, 410].includes(e.status)) await this.purge()
        throw e
      }
      this.disconnected = true
      this.#notify()
      const cached = await this.#read<Scaled>(key)
      if (cached?.recipe.id === card.id && cached.recipe.version === card.version && cached.locale === locale)
        return cached
      throw e
    }
  }
  bookmarked(id: string, version: string) {
    return this.saved.some((b) => b.recipeId === id && b.version === version)
  }
  async save(card: RecipeCard) {
    const remove = this.bookmarked(card.id, card.version)
    this.saved = await request<Bookmark[]>(
      `me/bookmarks/${card.id}`,
      remove ? 'DELETE' : 'PUT',
      remove ? undefined : { version: card.version },
    )
    await this.#cache('saved', this.saved)
    this.#notify()
    return !remove
  }
  async begin(snapshot: Scaled) {
    const {
      recipe: { id: recipeId, version },
      portions,
      locale,
    } = snapshot
    const start = { recipeId, version, portions, locale }
    const token = JSON.stringify(start)
    const key = this.#submit.get(token) ?? crypto.randomUUID()
    this.#submit.set(token, key)
    const canonical = await request<Session>(sessions, 'POST', start, key)
    const session = (await this.recovery?.remember(canonical)) ?? canonical
    this.#submit.delete(token)
    this.active = byRevision(this.active, session)
    this.#notify()
    return session
  }
  async update(session: Session, action: Progress | Finish) {
    const next = await (this.recovery?.apply(session, action) ??
      submit(session.id, crypto.randomUUID(), session.revision, action))
    this.active = byRevision(this.active, next)
    if (await this.recovery?.pending()) this.disconnected = !navigator.onLine
    this.#notify()
    return next
  }
  async latest(id: string) {
    const latest = await request<Session>(`${sessions}/${id}`)
    const entry = (await this.recovery?.remember(latest, true)) ?? latest
    this.active = byRevision(this.active, entry)
    this.#notify()
    return entry
  }
}
