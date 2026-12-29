import type { Door, KeptWeek } from '../../packages/contracts/account.ts'
import type {
  Bookmark,
  Finish,
  History,
  Locale,
  Popular,
  Progress,
  Scaled,
  Session,
} from '../../packages/contracts/cooking.ts'
import type { ServedDraft } from '../../packages/contracts/draft.ts'
import type { Plan, PlanRequest, Week, WeekRequest } from '../../packages/contracts/plan.ts'
import type { RecipeCard, SnapshotMeta } from '../../packages/contracts/scene.ts'
import { closed, readDoor, setDoor, theDoor } from './account/door.ts'
import { shownTo } from './diet/choice.ts'
import { clearFirst } from './diet/kept.ts'
import { cautionOf } from './facts/caution.ts'
import { joinMeals, marked, match, readMeals, readSaves, writeSaves } from './kept.ts'
import { Offline } from './offline.ts'
import { covers } from './plan/food.ts'
import { readWish } from './plan/wish.ts'
import { forgetPlan, hearPlans, recallPlans, shownDishes } from './plans/state.ts'
import type { OfflineCopy, ServerCopy } from './settings/copy.ts'
import { type Erased, LOST, lapsed, OWED, readOwed, settled, writeOwed } from './settings/owed.ts'
import { forget, language, preference, stored } from './ui.ts'
import { sameWeek } from './week/ask.ts'
import { forgetWeek } from './week/store.ts'

/** A plan, when it was worked out, and whether it is an old copy shown while offline. */
export type Answer = { plan: Plan; at: number; old: boolean }
export type WeekAnswer = { week: Week; at: number; old: boolean }
export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}
const PATIENCE = 10
/**
 * Gives up after so many seconds the app was awake. One long timer would fire the moment a
 * phone wakes a frozen app, and throw away an answer that is already there.
 */
function patience(giveUp: () => void) {
  let left = PATIENCE
  const tick = window.setInterval(() => {
    left -= 1
    if (left > 0) return
    clearInterval(tick)
    giveUp()
  }, 1000)
  return () => clearInterval(tick)
}
export async function request<T>(
  path: string,
  method = 'GET',
  value?: object,
  key?: string,
  expected?: string,
  /** Lets a newer request call this one off. */
  signal?: AbortSignal,
): Promise<T> {
  const timeout = new AbortController()
  signal?.addEventListener('abort', () => timeout.abort(), { once: true })
  if (signal?.aborted) timeout.abort()
  const settled = patience(() => timeout.abort())
  try {
    const headers: Record<string, string> = { 'X-Kucino': 'recipe' }
    if (expected) headers['X-Kucino-Profile'] = expected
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
    settled()
  }
}
/**
 * Tells the server of an erasing it has not heard of yet (settings/owed.ts), and says how that
 * went. `later` is a later start than the erasing itself: where the server can then no longer
 * be told, the number is kept for the person to be told once (settings/erase.ts).
 */
async function tellOwed(later = true) {
  const raw = stored(OWED)
  const owed = readOwed(raw, Date.now())
  if (!owed) {
    const number = lapsed(raw, Date.now())
    if (number) preference(LOST, number)
    forget(OWED)
    return 'none'
  }
  let status = 0
  try {
    if (navigator.onLine) {
      await request('demo', 'DELETE', undefined, undefined, owed.account)
      status = 200
    }
  } catch (error) {
    status = error instanceof ApiError ? error.status : 0
  }
  const answer = settled(status)
  if (answer === 'unknown' && later) preference(LOST, owed.account)
  if (answer !== 'later') forget(OWED)
  return answer
}
const LOVED = 'kucino-loved'
const COOKED = 'kucino-cooked'
/** Whose hearts, week and meals this device holds: the number of an account, once they are in it. */
const HOLDER = 'kucino-holder'
type Told = { settings?: unknown; plans?: unknown }
/** Read each time: another tab may have changed it. */
const lovedHere = () => readSaves(stored(LOVED), Date.now())
type Edition = Pick<RecipeCard, 'id' | 'version'>
const retired = (error: unknown) => error instanceof ApiError && [404, 410].includes(error.status)
const sessions = 'cooking-sessions'
const pathFor = (card: RecipeCard) => `recipes/${card.id}/versions/${card.version}`
function byRevision(sessions: Session[], entry: Session) {
  return [entry, ...sessions.filter((s) => s.id !== entry.id)].filter(
    (s) => s.state === 'paused' || s.state === 'in_progress',
  )
}

/** The profile another tab says it erased, or nothing where the message says no such thing. */
function erasedOf(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null
  const number: unknown = Reflect.get(data, 'erased')
  return typeof number === 'string' ? number : null
}
/** The hearts, the week and the meals of one person leave this device. Another's must not meet them. */
function forgetThings() {
  forgetPlan()
  for (const key of [LOVED, COOKED, HOLDER]) forget(key)
  forgetWeek()
}
export class Kitchen {
  /** The whole collection. Only for what must not depend on taste: a dish on the stove, and iCloud. */
  every: RecipeCard[] = []
  saved: Bookmark[] = []
  history: History[] = []
  active: Session[] = []
  /** How many people love and cook each dish. Only what the server says, and only while online. */
  popular: Popular[] = []
  /** Whether the server has said what this person loves and cooked. Until then an empty list means nothing. */
  told = false
  recovery: Offline | null = null
  disconnected = false
  denied = false
  /** Another tab of this browser erased everything. This one has nothing left to show, and says why. */
  erasedElsewhere = false
  #account = ''
  /** Cooked before signing in, so in no account. They stay on this device when somebody signs out. */
  #before: History[] = []
  #left = false
  #expires = 0
  #counting = 0
  #inFlight: Promise<void> | null = null
  #submit: Map<string, string> = new Map()
  #listeners = new Set<() => void>()
  #channel: BroadcastChannel | null = null
  constructor() {
    try {
      this.#channel = new BroadcastChannel('kucino-demo-profile')
      this.#channel.onmessage = ({ data }) => {
        // A tab that erased says so first, and then that the profile is gone, as any tab does.
        if (this.#account && erasedOf(data) === this.#account) this.erasedElsewhere = true
        if (this.#account && (data === this.#account || this.erasedElsewhere)) void this.purge(false)
      }
    } catch {
      // The profile precondition still protects every private HTTP operation.
    }
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload()
    })
  }
  /** The number of this profile, to prove to the server whom a page speaks for. */
  get number() {
    return this.#account
  }
  /** The week of a signed-in person, as the server keeps it (week/sync.ts). */
  readonly keptWeek = {
    read: () => this.#request<KeptWeek>('me/week'),
    write: async (week: KeptWeek) => {
      try {
        return await this.#request<KeptWeek>('me/week', 'PUT', week)
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) return null
        throw error
      }
    },
  }
  async #request<T>(
    path: string,
    method = 'GET',
    value?: object,
    key?: string,
    signal?: AbortSignal,
  ): Promise<T> {
    if (this.denied) throw new ApiError(401, 'changed_profile')
    const account = this.#account
    try {
      const result = await request<T>(path, method, value, key, account, signal)
      if (this.denied || this.#account !== account) throw new ApiError(401, 'changed_profile')
      return result
    } catch (error) {
      if (error instanceof ApiError && [401, 403].includes(error.status)) await this.purge()
      throw error
    }
  }
  #send = async (id: string, key: string, revision: number, action: Progress | Finish) => {
    const finish = 'confirmCooked' in action
    const body = finish
      ? { ...action, expectedRevision: revision }
      : { event: action, expectedRevision: revision }
    return this.#request<Session>(`${sessions}/${id}${finish ? '/complete' : '/events'}`, 'POST', body, key)
  }
  /** What the pages were last told. */
  #said = ''
  /** All that a page can read here. The cards of an edition never change, so their names will do. */
  #state() {
    const cards = this.every.map((card) => `${card.id}@${card.version}`).join()
    const lists = [this.saved, this.history, this.active, this.popular]
    const flags = [this.told, this.disconnected, this.denied, stored(LOVED), stored(COOKED), theDoor()]
    return JSON.stringify([cards, lists, flags])
  }
  #notify() {
    // Once everything is erased the page only waits to be started again.
    if (this.#left) return
    this.#said = this.#state()
    for (const cb of this.#listeners) cb()
  }
  /**
   * After a look at the server, which every page asks for when it opens. Mostly the server says
   * what is known already, and then no page is made again for it.
   */
  #heard() {
    if (this.#state() !== this.#said) this.#notify()
  }
  /**
   * The dishes this person is shown. Every page reads this, so none can forget how they eat.
   * The answer may change at any time, and so may the collection.
   */
  get cards(): RecipeCard[] {
    // Not what the owner keeps for a plan this person has not. A dish on the stove is in `every`.
    return clearFirst(shownTo(shownDishes(this.every)), (card) => cautionOf(card, readWish()))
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
  has(edition: Edition) {
    return this.every.some((card) => card.id === edition.id && card.version === edition.version)
  }
  async #withdraw({ id, version }: Edition) {
    const keep = (item: { recipeId: string; version: string }) =>
      item.recipeId !== id || item.version !== version
    this.every = this.every.filter((card) => card.id !== id || card.version !== version)
    this.saved = this.saved.filter(keep)
    this.history = this.history.filter(keep)
    this.active = this.active.filter(
      ({ snapshot: { recipe } }) => recipe.id !== id || recipe.version !== version,
    )
    this.#notify()
    await this.recovery?.retire(id, version)
  }
  async #checkEdition<T>(edition: Edition, work: Promise<T>) {
    try {
      const data = await work
      if (!this.has(edition)) throw new ApiError(404, 'unavailable')
      return data
    } catch (error) {
      if (retired(error)) await this.#withdraw(edition)
      throw error
    }
  }
  async #load() {
    let profile: SnapshotMeta | null = null
    try {
      // An erasing the server has not heard of goes first. Until it has, nothing else is sent.
      if ((await tellOwed()) === 'later') throw new TypeError('owed')
      const opened = await this.#request<SnapshotMeta & Partial<Door> & Told>('demo', 'POST', {})
      profile = opened
      if (this.#account && this.#account !== profile.account) {
        await this.purge()
        throw new ApiError(401, 'changed_profile')
      }
      this.#account = profile.account
      this.every = profile.cards
      this.disconnected = false
      const { person = null, accounts = false, guest = closed().guest } = opened
      setDoor({ person, accounts, guest })
      hearPlans(opened, !!person)
      const holder = stored(HOLDER)
      if (person && holder && holder !== profile.account) forgetThings()
    } catch (e) {
      // Who is signed in cannot be found out just now. The device goes on from its own copy, and is
      // neither taken for a guest nor signed out.
      if (e instanceof ApiError && e.code !== 'accounts_unavailable') throw e
      this.disconnected = true
    }
    if (!this.recovery || profile) {
      const recovery = await Offline.open(profile, this.#send)
      if (this.denied) {
        if (profile?.account === recovery?.account) await recovery?.forget()
        throw new ApiError(401, 'changed_profile')
      }
      this.recovery = recovery
    }
    if (profile) {
      // A fresh grant includes the complete set of currently visible editions.
      for (const old of (await this.#read<RecipeCard[]>('cards')) ?? []) {
        if (!this.has(old)) await this.recovery?.retire(old.id, old.version)
      }
      await this.#cache('cards', profile.cards)
      await this.#cache('expiry', profile.until)
      await this.#cache('door', theDoor())
    } else {
      setDoor(readDoor(await this.#read('door')))
      recallPlans()
      this.every = (await this.#read<RecipeCard[]>('cards')) ?? []
      this.#account = this.recovery?.account ?? ''
      this.saved = (await this.#read<Bookmark[]>('saved')) ?? []
      if (!this.every.length) throw new ApiError(503, 'offline')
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
    if (!this.told) {
      // What this device keeps itself is there before the server has said anything, and without it.
      const here = (row: Bookmark) => this.has({ id: row.recipeId, version: row.version })
      if (!this.saved.length) this.saved = match(lovedHere(), []).loved.filter(here)
      if (!this.history.length) this.history = joinMeals(readMeals(stored(COOKED)), []).filter(here)
    }
  }
  async init() {
    await this.#load()
    // The first page is made from this, so it has been told.
    this.#said = this.#state()
    if (!this.disconnected) void this.refresh()
  }
  /** The server is being asked again after a lost connection, and has not answered yet. */
  get asking() {
    return this.#inFlight !== null
  }
  async reconnect() {
    if (this.#inFlight) return this.#inFlight
    this.#inFlight = (async () => {
      await this.#load()
      await this.refresh()
    })().finally(() => {
      // Told only now: until here a page that asks hears that the server is still being asked.
      this.#inFlight = null
      this.#notify()
    })
    return this.#inFlight
  }
  async refresh() {
    if (this.disconnected || this.denied) return
    try {
      await this.recovery?.sync().catch((e) => {
        if (e.status !== 409) throw e
      })
      const known = await this.#read<RecipeCard[]>('cards')
      if (known) {
        this.every = this.every.filter((card) =>
          known.some((c) => c.id === card.id && c.version === card.version),
        )
        this.#heard()
      }
      const [saved, history, active] = await Promise.all([
        this.#request<Bookmark[]>('me/bookmarks'),
        this.#request<History[]>('me/cooking-history'),
        this.#request<Session[]>(sessions),
      ])
      const visible = (row: Bookmark) => this.has({ id: row.recipeId, version: row.version })
      this.saved = (await this.#remind(saved)).filter(visible)
      this.#before = readMeals(stored(COOKED)).filter((meal) => !history.some((one) => one.id === meal.id))
      const meals = joinMeals(readMeals(stored(COOKED)), history)
      if (meals.length) preference(COOKED, JSON.stringify(meals))
      this.history = meals.filter(visible)
      this.told = true
      await this.#cache('saved', this.saved)
      let live = active
      if (this.recovery) {
        for (const session of active)
          if (this.has(session.snapshot.recipe)) await this.recovery.remember(session)
        const local = await this.recovery.sessions()
        for (const old of local) {
          if (active.some((s) => s.id === old.id)) continue
          try {
            const remote = await this.#request<Session>(`${sessions}/${old.id}`)
            await this.recovery.remember(remote)
          } catch (error) {
            if (!retired(error)) throw error
            await this.#withdraw(old.snapshot.recipe)
          }
        }
        live = await this.recovery.sessions()
      }
      this.active = live
      void this.#count()
    } catch (e) {
      if (e instanceof ApiError && [401, 403].includes(e.status)) await this.purge()
      else if (!(e instanceof ApiError)) this.disconnected = true
    }
    this.#heard()
  }
  /** Asks again for the hearts the server has forgotten. The list on this device is what counts. */
  async #remind(served: Bookmark[]) {
    // Once an account holds them, its list is what counts: a heart taken back on another device is gone here too.
    if (theDoor().person && stored(HOLDER) === this.#account) {
      preference(LOVED, writeSaves(match(readSaves(null, Date.now()), served).saves))
      return served
    }
    let all = true
    const { loved, again, saves } = match(lovedHere(), served)
    if (loved.length) preference(LOVED, writeSaves(saves))
    for (const { recipeId, version } of again) {
      if (!this.has({ id: recipeId, version })) continue
      try {
        await this.#request(`me/bookmarks/${recipeId}`, 'PUT', { version })
      } catch (error) {
        all = false
        // The next look asks again. Only a profile that is no longer ours has to stop this one.
        if (!(error instanceof ApiError) || [401, 403].includes(error.status)) throw error
      }
    }
    if (all && theDoor().person) preference(HOLDER, this.#account)
    return loved
  }
  /** Nice to know, so nothing waits for it, and the last numbers stay where new ones cannot be had. */
  async #count() {
    const mine = ++this.#counting
    try {
      const popular = await this.#request<Popular[]>('popular')
      if (mine !== this.#counting || this.denied) return
      this.popular = popular
      this.#heard()
    } catch {
      // Hearts and lists work without numbers.
    }
  }
  async purge(broadcast = true) {
    if (this.denied) return
    this.denied = true
    clearTimeout(this.#expires)
    const recovery = this.recovery
    if (broadcast && this.#account) this.#channel?.postMessage(this.#account)
    this.#channel?.close()
    this.#channel = null
    this.#submit.clear()
    this.every = []
    this.active = []
    this.saved = []
    this.history = []
    this.recovery = null
    this.#notify()
    await recovery?.forget()
  }
  /**
   * Somebody else from here on: this page shows nothing more and the app starts again. After
   * signing out (`person`) what the account holds leaves the device. With the account gone (`all`)
   * everything does.
   */
  async handOver(gone: 'nothing' | 'person' | 'all' = 'nothing') {
    this.#left = true
    const before = this.#before
    if (gone !== 'nothing') forgetThings()
    if (gone === 'person' && before.length) preference(COOKED, JSON.stringify(before))
    await this.purge()
  }
  /**
   * "Erase my data". Everything about this person leaves the device at once, connection or not.
   * Then the server is told. Where it cannot be, a note stays, and it is told before anything
   * else is sent (`#load`). Says which of the two happened, and the number that was erased.
   */
  async leave(cleared: () => void = () => {}): Promise<{ erased: Erased; number: string }> {
    const number = this.#account
    if (number) preference(OWED, writeOwed(number, Date.now()))
    forget(LOVED)
    forget(COOKED)
    forget(HOLDER)
    forgetPlan(true)
    this.#left = true
    if (number) this.#channel?.postMessage({ erased: number })
    await this.purge()
    await Offline.clear().catch(() => {})
    cleared()
    const answer = number ? await tellOwed(false) : 'unknown'
    return { erased: answer === 'told' ? 'both' : answer === 'later' ? 'device' : 'unknown', number }
  }
  /**
   * What the server holds for this person, asked for now. Nothing where it cannot be reached,
   * or does not answer within `wait` milliseconds: the copy says so and nobody is kept waiting.
   */
  async held(wait = 4000): Promise<ServerCopy | null> {
    if (this.disconnected || this.denied || !navigator.onLine) return null
    const limit = new AbortController()
    const timer = window.setTimeout(() => limit.abort(), wait)
    const ask = <T>(path: string) => this.#request<T>(path, 'GET', undefined, undefined, limit.signal)
    try {
      const { person } = theDoor()
      const [hearts, cooked, cooking, week] = await Promise.all([
        ask<Bookmark[]>('me/bookmarks'),
        ask<History[]>('me/cooking-history'),
        ask<Session[]>(sessions),
        person ? ask<KeptWeek>('me/week') : null,
      ])
      const mine = { number: this.#account, hearts, cooked, cooking }
      return person ? { ...mine, account: { email: person.email, week: week?.days } } : mine
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  }
  /** What this device keeps about them for use without a connection. */
  async keptOffline(): Promise<OfflineCopy | null> {
    return (await this.recovery?.held().catch(() => null)) ?? null
  }
  async detail(card: RecipeCard, portions?: string, locale: Locale = language) {
    const path = pathFor(card)
    const url = `${path}?locale=${locale}${portions ? `&portions=${encodeURIComponent(portions)}` : ''}`
    const key = ['detail', card.id, card.version, locale, portions ?? 'base'].join('.')
    try {
      if (this.disconnected || !navigator.onLine) throw new TypeError('offline')
      const data = await this.#request<Scaled>(url)
      if (data.recipe.id !== card.id || data.recipe.version !== card.version || data.locale !== locale)
        throw new ApiError(409, 'edition')
      await this.#cache(key, data)
      return data
    } catch (e) {
      if (e instanceof ApiError) {
        if ([401, 403].includes(e.status)) await this.purge()
        if (retired(e)) await this.#withdraw(card)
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
  /** The recipe of a dish on a menu. The last answer for the same number of people serves offline. */
  async draft(id: string, people?: number): Promise<ServedDraft> {
    const key = ['menu', id, language, people ?? 'base'].join('.')
    try {
      if (this.disconnected || !navigator.onLine) throw new TypeError('offline')
      const data = await this.#request<ServedDraft>(
        `menu/${id}?locale=${language}${people ? `&portions=${people}` : ''}`,
      )
      await this.#cache(key, data)
      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      const cached = await this.#read<ServedDraft>(key)
      if (cached?.id === id) return cached
      throw error
    }
  }
  /**
   * Dishes for a budget. The server works the money out each time and keeps nothing. Offline, the
   * last answer comes back marked `old`, because it cannot be worked out again here. It does not
   * where it cannot stand for this request: a typed line nobody has read, or something that must
   * be left out now and was not then.
   */
  async plan(wish: PlanRequest, signal: AbortSignal): Promise<Answer> {
    try {
      if (this.disconnected || !navigator.onLine) throw new TypeError('offline')
      const plan = await this.#request<Plan>('plans/generate', 'POST', wish, undefined, signal)
      const answer = { plan, at: this.now() }
      await this.#cache('plan', answer)
      return { ...answer, old: false }
    } catch (e) {
      if (e instanceof ApiError || signal.aborted) throw e
      this.disconnected = true
      this.#notify()
      const kept = await this.#read<{ plan: Plan; at: number }>('plan')
      if (kept && !wish.text && covers(kept.plan, wish)) return { ...kept, old: true }
      throw e
    }
  }
  /** The same for a week: dishes for its open meals, and one shopping list for all of it. */
  async week(wanted: WeekRequest, signal: AbortSignal): Promise<WeekAnswer> {
    try {
      if (this.disconnected || !navigator.onLine) throw new TypeError('offline')
      const week = await this.#request<Week>('plans/week', 'POST', wanted, undefined, signal)
      const answer = { week, at: this.now() }
      await this.#cache('week', answer)
      return { ...answer, old: false }
    } catch (e) {
      if (e instanceof ApiError || signal.aborted) throw e
      this.disconnected = true
      this.#notify()
      const kept = await this.#read<{ week: Week; at: number }>('week')
      if (kept && sameWeek(kept.week, wanted)) return { ...kept, old: true }
      throw e
    }
  }
  bookmarked(id: string, version: string) {
    return this.saved.some((b) => b.recipeId === id && b.version === version)
  }
  async save(card: RecipeCard) {
    const remove = this.bookmarked(card.id, card.version)
    const served = await this.#checkEdition(
      card,
      this.#request<Bookmark[]>(
        `me/bookmarks/${card.id}`,
        remove ? 'DELETE' : 'PUT',
        remove ? undefined : { version: card.version },
      ),
    )
    const saves = marked(lovedHere(), card.id, card.version, !remove, Date.now())
    preference(LOVED, writeSaves(saves))
    this.saved = match(saves, served).loved.filter(({ recipeId: id, version }) => this.has({ id, version }))
    await this.#cache('saved', this.saved)
    this.#notify()
    void this.#count()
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
    const canonical = await this.#checkEdition(
      snapshot.recipe,
      this.#request<Session>(sessions, 'POST', start, key),
    )
    const session = (await this.recovery?.remember(canonical)) ?? canonical
    this.#submit.delete(token)
    this.active = byRevision(this.active, session)
    this.#notify()
    return session
  }
  async update(session: Session, action: Progress | Finish) {
    const next = await this.#checkEdition(
      session.snapshot.recipe,
      this.recovery?.apply(session, action) ??
        this.#send(session.id, crypto.randomUUID(), session.revision, action),
    )
    this.active = byRevision(this.active, next)
    if (await this.recovery?.pending()) this.disconnected = !navigator.onLine
    this.#notify()
    return next
  }
  async latest({ id, snapshot }: Session) {
    const latest = await this.#checkEdition(snapshot.recipe, this.#request<Session>(`${sessions}/${id}`))
    const entry = (await this.recovery?.remember(latest, true)) ?? latest
    this.active = byRevision(this.active, entry)
    this.#notify()
    return entry
  }
}
