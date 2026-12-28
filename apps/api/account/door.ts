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
import { Renewals } from './renewal.ts'
import { Rows } from './rows.ts'
import { type Claims, Keys } from './token.ts'
import { away } from './wire.ts'

/** Somebody whose token was checked on this very request. `access` never leaves the server. */
export type Signed = Person & { id: string; access: string; session: string | null; expires: number }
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
// Eight digits at least: a guesser gets five tries from each place, and there may be many places.
const entering = z.strictObject({ email, code: z.string().regex(/^[0-9]{8,10}$/) })
/** One caller's dealings with one address. Only that caller is ever told about them. */
const both = (caller: string, address: string) => `${caller}\0${address}`

/** Signing in and out, and who is signed in. Only made when accounts are switched on. */
export class Accounts {
  #project: Project
  #auth: Auth
  #keys: Keys
  #brake: Brake
  #secure: boolean
  #pace: number
  #now: () => number
  #renewals: Renewals
  /** Sign-ins that ended on this server, until their last token has run out. */
  #ended = new Map<string, number>()

  constructor(project: Project, { secure, pace = 2500, now = Date.now }: Options) {
    this.#project = project
    this.#auth = new Auth(project)
    this.#keys = new Keys(project, () => this.#auth.keys())
    this.#brake = new Brake(now)
    this.#renewals = new Renewals(this.#auth, this.#brake, now)
    this.#secure = secure
    this.#pace = pace
    this.#now = now
  }

  #signed(claims: Claims, access: string): Signed {
    const { id, email, session, expires } = claims
    // The address of the checked token against the owner's, which only the server knows. An
    // address alone opens nothing: the token has to come from a code that was sent to it.
    return { id, email, access, session, expires, admin: claims.byCode && email === this.#project.admin }
  }
  #keep(res: ServerResponse, session: Session, claims: Claims) {
    writeCookies(res, this.#secure, session, Math.max(1, Math.floor((claims.expires - this.#now()) / 1000)))
  }
  /** A good token of a sign-in that ended here opens nothing, for as long as such a token can live. */
  #over(claims: Claims) {
    const now = this.#now()
    for (const [session, until] of this.#ended) if (until <= now) this.#ended.delete(session)
    return claims.session !== null && this.#ended.has(claims.session)
  }
  #end(req: IncomingMessage, signed: Signed | null) {
    const { refresh } = readCookies(req, this.#secure)
    if (refresh) this.#renewals.end(refresh)
    if (!signed?.session) return
    if (this.#ended.size >= 20000)
      for (const old of [...this.#ended.keys()].slice(0, 5000)) this.#ended.delete(old)
    // A token renewed a moment ago by another request lives an hour from then.
    this.#ended.set(signed.session, Math.max(signed.expires, this.#now() + HOUR) + MINUTE)
  }

  /**
   * Who is signed in, by the cookies of this request. Renews a token with under a minute left.
   * Throws "away" when that cannot be found out just now. A pair that is no longer good makes
   * a guest, and its cookies are left alone: another request may have brought newer ones.
   *
   * With `renew` false the project is not asked: whoever cannot be told without it is "away".
   * That is for what everybody may have, where nobody shall wait for the project or wear it out.
   */
  async person(
    req: IncomingMessage,
    res: ServerResponse,
    caller: string,
    renew = true,
  ): Promise<Signed | null> {
    const { access, refresh } = readCookies(req, this.#secure)
    if (!access && !refresh) return null
    const now = this.#now()
    const claims = access ? await this.#keys.check(access, now) : null
    const still = claims && access && !this.#over(claims) ? this.#signed(claims, access) : null
    if (!refresh || (claims && claims.expires - now > MINUTE)) return still
    if (!renew) {
      if (still) return still
      throw away()
    }
    let session: Session | null
    try {
      session = await this.#renewals.pair(refresh, caller)
    } catch (error) {
      if (still) return still
      throw error
    }
    if (!session) return still
    const fresh = await this.#keys.check(session.access, now)
    if (!fresh) throw away()
    // Renewed a moment before the sign-in ended: the new pair is as over as the old one.
    if (this.#over(fresh)) return null
    this.#keep(res, session, fresh)
    return this.#signed(fresh, session.access)
  }

  /**
   * Sends a code. The answer, and the time it takes, are the same for an address that has an
   * account, for one that has none and for the owner's: nothing here looks at which it is.
   *
   * "Too soon" is said only for what this caller did itself. That others asked for the same
   * address is never said: then nothing is sent, and the answer is the same as when it was.
   */
  async code(req: IncomingMessage, caller: string): Promise<void> {
    const asked = await body(req, asking)
    const until = performance.now() + this.#pace
    const mine = both(caller, asked.email)
    this.#brake.take('ask by caller', caller, 10, HOUR)
    this.#brake.take('ask again', mine, 1, MINUTE)
    this.#brake.take('ask', mine, 5, HOUR)
    const quiet =
      this.#brake.full('ask again at address', asked.email, 1, MINUTE) ||
      this.#brake.full('ask at address', asked.email, 20, HOUR)
    if (!quiet) {
      this.#brake.take('ask again at address', asked.email, 1, MINUTE)
      this.#brake.take('ask at address', asked.email, 20, HOUR)
    }
    const sent = quiet
      ? null
      : this.#auth.send(asked.email).then(
          () => null,
          (error: unknown) => error,
        )
    // Not answered by then: the code may still be on its way, and the page says so anyhow.
    const failed = await Promise.race([sent, sleep(this.#pace).then(() => null)])
    await sleep(Math.max(0, until - performance.now()))
    if (failed) throw failed
  }

  /**
   * Signs in with the code. A wrong and an old code are told apart only by what this server
   * remembers of this caller's own asking: what others did with the address changes no answer.
   */
  async enter(req: IncomingMessage, res: ServerResponse, caller: string): Promise<Signed> {
    const { email, code } = await body(req, entering)
    const mine = both(caller, email)
    this.#brake.take('guess by caller', caller, 20, 15 * MINUTE)
    // Five from one place. Over all places far more, so that a stranger's guesses do not lock
    // the owner of the address out, and still not without end.
    this.#brake.take('guess', mine, 5, 15 * MINUTE)
    this.#brake.take('guess at address', email, 30, 15 * MINUTE)
    const session = await this.#auth.enter(email, code)
    const now = this.#now()
    if (!session) {
      const asked = this.#brake.last('ask', mine)
      throw new StoreError(401, asked !== null && now - asked > CODE_LIFE ? 'code_old' : 'code_wrong')
    }
    const claims = await this.#keys.check(session.access, now)
    // A session for somebody else than was asked for is not taken.
    if (!claims || claims.email !== email) throw away()
    this.#brake.forget('guess', mine)
    this.#keep(res, session, claims)
    return this.#signed(claims, session.access)
  }

  /**
   * Signs this device out. It always works here, whatever the project says or does not say, and
   * on this server the sign-in is over for every copy of its cookies. The answer says whether the
   * project ended it too. If not, a copied stay cookie still works on another server.
   */
  async leave(req: IncomingMessage, res: ServerResponse, signed: Signed | null): Promise<boolean> {
    const { access, refresh } = readCookies(req, this.#secure)
    writeCookies(res, this.#secure, null)
    this.#end(req, signed)
    const token = signed?.access ?? access
    // Without a token there is nothing to end at the project, unless a stay cookie is left over.
    return token ? this.#auth.leave(token) : !refresh
  }
  /**
   * Before something that cannot be undone: is this sign-in still there? A copied token outlives
   * signing out by up to an hour. Refused when it is gone, and when that cannot be found out.
   */
  async sure(signed: Signed): Promise<void> {
    if (!(await this.#auth.there(signed.access, signed.id))) throw new StoreError(401, 'changed_profile')
  }
  /** "Delete my account": the person and every row, then the cookies. */
  async remove(req: IncomingMessage, res: ServerResponse, signed: Signed): Promise<void> {
    await this.sure(signed)
    await new Rows(this.#project, signed.access, signed.id).deleteAccount()
    this.#end(req, signed)
    writeCookies(res, this.#secure, null)
  }
  /**
   * When the page opens: is this person still there? A token outlives a deleted account, and a
   * sign-in that was ended, by up to an hour, and for that hour it must open nothing. Cookies
   * that are no longer good go here too.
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
