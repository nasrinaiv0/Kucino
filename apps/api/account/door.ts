import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import type { Person } from '../../../packages/contracts/account.ts'
import type { Catalog } from '../catalog.ts'
import { body } from '../http.ts'
import { StoreError } from '../storage/errors.ts'
import { Auth, type Session } from './auth.ts'
import { Brake } from './brake.ts'
import { readCookies, writeCookies } from './cookies.ts'
import { Kitchen } from './kitchen.ts'
import { address, type Project } from './project.ts'
import { Rows } from './rows.ts'
import { type Claims, Keys } from './token.ts'
import { away } from './wire.ts'

/** Somebody whose token was checked on this very request. `access` never leaves the server. */
export type Signed = Person & { id: string; access: string }
type Options = {
  /** Over HTTPS, which a hosted copy always is. */
  secure: boolean
  /** How long asking for a code takes, for every address alike. */
  pace?: number
  now?: () => number
}
const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** How long a code is good for. The owner sets the same in the project (review request, section 48). */
export const CODE_LIFE = 10 * MINUTE
const email = z
  .string()
  .max(254)
  .transform((text) => text.trim().toLowerCase())
  .pipe(address)
const asking = z.strictObject({ email })
const entering = z.strictObject({ email, code: z.string().regex(/^[0-9]{6,10}$/) })

/** Signing in and out, and who is signed in. Only made when accounts are switched on. */
export class Accounts {
  #project: Project
  #auth: Auth
  #keys: Keys
  #brake: Brake
  #secure: boolean
  #pace: number
  #now: () => number
  #renewing = new Map<string, { at: number; pair: Promise<Session | null> }>()

  constructor(project: Project, { secure, pace = 2500, now = Date.now }: Options) {
    this.#project = project
    this.#auth = new Auth(project)
    this.#keys = new Keys(project, () => this.#auth.keys())
    this.#brake = new Brake(now)
    this.#secure = secure
    this.#pace = pace
    this.#now = now
  }

  #signed(claims: Claims, access: string): Signed {
    const { id, email } = claims
    // The address of the checked token against the owner's, which only the server knows. An
    // address alone opens nothing: the token has to come from a code that was sent to it.
    return { id, email, access, admin: claims.byCode && email === this.#project.admin }
  }
  #keep(res: ServerResponse, session: Session, claims: Claims) {
    writeCookies(res, this.#secure, session, Math.max(1, Math.floor((claims.expires - this.#now()) / 1000)))
  }
  /**
   * One renewal for all requests that come with the same old pair, also those a moment later:
   * each gets the same new pair, and none finds the old one used up.
   */
  #renewed(refresh: string) {
    const now = this.#now()
    for (const [name, { at }] of this.#renewing) if (now - at > 30_000) this.#renewing.delete(name)
    const name = createHash('sha256').update(refresh).digest('base64url')
    const running = this.#renewing.get(name) ?? { at: now, pair: this.#auth.renew(refresh) }
    this.#renewing.set(name, running)
    running.pair.catch(() => this.#renewing.delete(name))
    return running.pair
  }

  /**
   * Who is signed in, by the cookies of this request. Renews a token with under a minute left.
   * Throws "away" when that cannot be found out just now. A pair that is no longer good makes
   * a guest, and its cookies are left alone: another request may have brought newer ones.
   */
  async person(req: IncomingMessage, res: ServerResponse): Promise<Signed | null> {
    const { access, refresh } = readCookies(req, this.#secure)
    if (!access && !refresh) return null
    const now = this.#now()
    const claims = access ? await this.#keys.check(access, now) : null
    const still = claims && access ? this.#signed(claims, access) : null
    if (!refresh || (claims && claims.expires - now > MINUTE)) return still
    let session: Session | null
    try {
      session = await this.#renewed(refresh)
    } catch (error) {
      if (still) return still
      throw error
    }
    if (!session) return still
    const fresh = await this.#keys.check(session.access, now)
    if (!fresh) throw away()
    this.#keep(res, session, fresh)
    return this.#signed(fresh, session.access)
  }

  /**
   * Sends a code. The answer, and the time it takes, are the same for an address that has an
   * account, for one that has none and for the owner's: nothing here looks at which it is.
   */
  async code(req: IncomingMessage, caller: string): Promise<void> {
    const asked = await body(req, asking)
    const until = performance.now() + this.#pace
    this.#brake.take('ask by caller', caller, 10, HOUR)
    this.#brake.take('ask again', asked.email, 1, MINUTE)
    this.#brake.take('ask', asked.email, 5, HOUR)
    const sent = this.#auth.send(asked.email).then(
      () => null,
      (error: unknown) => error,
    )
    // Not answered by then: the code may still be on its way, and the page says so anyhow.
    const failed = await Promise.race([sent, sleep(this.#pace).then(() => null)])
    await sleep(Math.max(0, until - performance.now()))
    if (failed) throw failed
  }

  /** Signs in with the code. A wrong and an old code are told apart only by this server's memory. */
  async enter(req: IncomingMessage, res: ServerResponse, caller: string): Promise<Signed> {
    const { email, code } = await body(req, entering)
    this.#brake.take('guess by caller', caller, 20, 15 * MINUTE)
    this.#brake.take('guess', email, 5, 15 * MINUTE)
    const session = await this.#auth.enter(email, code)
    const now = this.#now()
    if (!session) {
      const asked = this.#brake.last('ask', email)
      throw new StoreError(401, asked !== null && now - asked > CODE_LIFE ? 'code_old' : 'code_wrong')
    }
    const claims = await this.#keys.check(session.access, now)
    // A session for somebody else than was asked for is not taken.
    if (!claims || claims.email !== email) throw away()
    this.#brake.forget('guess', email)
    this.#keep(res, session, claims)
    return this.#signed(claims, session.access)
  }

  /** Signs this device out. It always works here, whatever the project says or does not say. */
  async leave(req: IncomingMessage, res: ServerResponse, signed: Signed | null): Promise<void> {
    const access = signed?.access ?? readCookies(req, this.#secure).access
    writeCookies(res, this.#secure, null)
    if (access) await this.#auth.leave(access)
  }
  /** "Delete my account": the person and every row, then the cookies. */
  async remove(res: ServerResponse, signed: Signed): Promise<void> {
    await new Rows(this.#project, signed.access, signed.id).deleteAccount()
    writeCookies(res, this.#secure, null)
  }
  /**
   * When the page opens: is this person still there? A token outlives a deleted account by up to
   * an hour, and for that hour it must open nothing. Cookies that are no longer good go here too.
   */
  async arrive(req: IncomingMessage, res: ServerResponse, signed: Signed | null): Promise<Signed | null> {
    const there = signed && (await this.#auth.there(signed.access, signed.id).catch(() => true))
    if (there) return signed
    const { access, refresh } = readCookies(req, this.#secure)
    if (access || refresh) writeCookies(res, this.#secure, null)
    return null
  }
  kitchen(signed: Signed, catalog: Catalog) {
    return new Kitchen(new Rows(this.#project, signed.access, signed.id), catalog)
  }
}
