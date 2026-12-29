import type { IncomingMessage, ServerResponse } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import type { Enrolment, Me, Step } from '../../../packages/contracts/owner.ts'
import { Brake } from '../account/brake.ts'
import { address, type Project } from '../account/project.ts'
import { type Claims, Keys } from '../account/token.ts'
import { body } from '../http.ts'
import { StoreError } from '../storage/errors.ts'
import { OwnerAuth } from './auth.ts'
import { readOwner, writeOwner } from './cookie.ts'
import { OwnerRows } from './rows.ts'

const QUARTER = 15 * 60_000
/** The set-up code as it was typed: twelve letters and digits, with or without dashes and spaces. */
const setup = z.string().min(1).max(40).optional()
const entering = z.strictObject({ email: address, password: z.string().min(1).max(256), setup })
const code = z.strictObject({ code: z.string().regex(/^[0-9]{6}$/), setup })
const beginning = z.strictObject({ setup })
const nothing = z.strictObject({})
const wrong = () => new StoreError(401, 'wrong')
const signIn = () => new StoreError(401, 'sign_in')

type Options = { secure: boolean; pace?: number; now?: () => number }
export type Owner = Claims & { access: string }

/**
 * Who is at the console: the address and password, then the code of an authenticator app. What
 * this server believes of somebody opens nothing by itself: every call that reads or changes
 * anything goes to the database with the owner's own token, and the database checks the table of
 * owners and the second factor again (owner/rows.ts).
 *
 * The first time, a set-up code from the project's SQL editor is needed as well (supabase/
 * migrations, owner_new): at the password, before an authenticator secret is handed out, and when
 * the first code is given. Until then an owner is no owner here, and whoever has only the
 * password hears what a stranger hears.
 */
export class Console {
  readonly project: Project
  #auth: OwnerAuth
  #keys: Keys
  #brake: Brake
  #secure: boolean
  #pace: number
  #now: () => number

  constructor(project: Project, { secure, pace = 1500, now = Date.now }: Options) {
    this.project = project
    this.#auth = new OwnerAuth(project)
    this.#keys = new Keys(project, () => this.#auth.keys())
    this.#brake = new Brake(now)
    this.#secure = secure
    this.#pace = pace
    this.#now = now
  }
  /** Every call from one caller, whoever they are: far above what a console needs. */
  slow(caller: string) {
    this.#brake.take('any', caller, 300, 5 * 60_000)
  }
  /** Whoever the cookie names, by a token checked here. Nobody: the cookie goes. */
  async who(req: IncomingMessage, res: ServerResponse): Promise<Owner> {
    const access = readOwner(req, this.#secure)
    const claims = access ? await this.#keys.check(access, this.#now()) : null
    if (!access || !claims) {
      if (req.headers.cookie) writeOwner(res, this.#secure, null)
      throw signIn()
    }
    return { ...claims, access }
  }
  #keep(res: ServerResponse, owner: Owner, step: Step, first = false): Me {
    writeOwner(res, this.#secure, owner.access, owner.expires - this.#now())
    return { step, email: owner.email, until: owner.expires, setup: first }
  }
  async #checked(access: string | null): Promise<Owner | null> {
    const claims = access ? await this.#keys.check(access, this.#now()) : null
    return access && claims ? { ...claims, access } : null
  }
  async #factors(owner: Owner) {
    const factors = await this.#auth.factors(owner.access, owner.id)
    if (!factors) throw signIn()
    return factors
  }
  #rows = (owner: Owner) => new OwnerRows(this.project, owner.access)

  /**
   * Address and password. A wrong password, an address nobody has, a right password of somebody
   * who is no owner, and of an owner who has not sat down and brings no good set-up code, get the
   * same answer after the same wait: nobody learns from here who the owners are, or that one of
   * them has not set up yet. Whoever is turned away is signed out again at once.
   *
   * The brakes: one caller first, so that a flood from one place stops there and counts against
   * nobody else. Then one address from one place; one address from everywhere, far higher, so
   * that a stranger's guesses do not lock the owner out; and last, all that reaches the project.
   */
  async enter(req: IncomingMessage, res: ServerResponse, caller: string): Promise<Me> {
    const { email, password, setup: shown } = await body(req, entering)
    const who = email.trim().toLowerCase()
    const mine = `${caller}\0${who}`
    this.#brake.take('enter by', caller, 10, QUARTER)
    this.#brake.take('enter as', mine, 5, QUARTER)
    this.#brake.take('enter at', who, 100, QUARTER)
    this.#brake.take('enter', 'everybody', 1200, QUARTER)
    const until = performance.now() + this.#pace
    const found = await (async () => {
      const owner = await this.#checked(await this.#auth.enter(who, password))
      if (!owner) return null
      const stands = await this.#rows(owner).known()
      if (stands === 'seated') return { owner, first: false }
      if (stands === 'unseated' && shown && (await this.#rows(owner).begin(shown)))
        return { owner, first: true }
      void this.#auth.leave(owner.access)
      return null
    })().finally(() => sleep(Math.max(0, until - performance.now())))
    if (!found) throw wrong()
    this.#brake.back('enter by', caller)
    this.#brake.back('enter as', mine)
    this.#brake.back('enter at', who)
    const { verified } = await this.#factors(found.owner)
    // Seated, and the authenticator was taken away at the project: the set-up is to be done again.
    if (!found.first && !verified) throw new StoreError(409, 'not_enrolled')
    return this.#keep(res, found.owner, verified ? 'verify' : 'enrol', found.first)
  }
  /** Where this sign-in stands. With the second factor behind it, the database is asked whether it still lets in. */
  async me(req: IncomingMessage, res: ServerResponse): Promise<Me> {
    const owner = await this.who(req, res)
    if (owner.aal === 'aal2') {
      await this.#rows(owner).settings()
      return { step: 'in', email: owner.email, until: owner.expires, setup: false }
    }
    // Before the code. Somebody in the middle of the first set-up begins again: this server keeps
    // nothing of the set-up code, and neither does the page once it was left.
    if ((await this.#rows(owner).known()) !== 'seated') throw new StoreError(403, 'no_owner')
    return { step: 'verify', email: owner.email, until: owner.expires, setup: false }
  }
  /**
   * The first time only, and only with the set-up code: a secret for the authenticator app, as a
   * picture and as text. It counts once a code made from it was given (`verify`). Whoever has a
   * confirmed factor gets no second one here.
   */
  async enrol(req: IncomingMessage, res: ServerResponse, caller: string): Promise<Enrolment> {
    const { setup: shown } = await body(req, beginning)
    const owner = await this.who(req, res)
    this.#brake.take('setup by', caller, 20, QUARTER)
    this.#brake.take('enrol', owner.id, 5, 4 * QUARTER)
    if (!shown || !(await this.#rows(owner).begin(shown))) throw new StoreError(403, 'no_owner')
    const factors = await this.#factors(owner)
    if (factors.verified) throw new StoreError(409, 'enrolled')
    for (const begun of factors.open) await this.#auth.drop(owner.access, begun)
    const { qr, secret } = await this.#auth.enrol(owner.access)
    return { qr, secret }
  }
  /**
   * The code. A right one gives the sign-in that the database lets in, and is kept only if it
   * does: at the first set-up the database seats the owner with the set-up code, and afterwards it
   * takes only a sign-in made with the authenticator that was seated.
   */
  async verify(req: IncomingMessage, res: ServerResponse, caller: string): Promise<Me> {
    const given = await body(req, code)
    const owner = await this.who(req, res)
    this.#brake.take('code by', caller, 20, QUARTER)
    this.#brake.take('code of', owner.id, 5, QUARTER)
    const first = given.setup !== undefined
    if (first && !(await this.#rows(owner).begin(given.setup ?? ''))) throw new StoreError(403, 'no_owner')
    const factors = await this.#factors(owner)
    // At the set-up the authenticator just begun here comes first; one that is confirmed already
    // (the owner's own from before a new set-up code) may be the one that is seated instead.
    const tried = first ? [factors.open.at(-1), factors.verified] : [factors.verified]
    const mine = tried.filter((one) => typeof one === 'string')
    if (!mine.length) throw new StoreError(409, 'not_enrolled')
    for (const factor of mine) {
      const now = await this.#checked(await this.#auth.verify(owner.access, factor, given.code))
      if (!now || now.id !== owner.id || now.aal !== 'aal2') continue
      const rows = this.#rows(now)
      const let_in = first
        ? await rows.seat(given.setup ?? '')
        : await rows.settings().then(
            () => true,
            () => false,
          )
      if (!let_in) {
        void this.#auth.leave(now.access)
        writeOwner(res, this.#secure, null)
        throw new StoreError(403, 'no_owner')
      }
      this.#brake.forget('code of', owner.id)
      return this.#keep(res, now, 'in')
    }
    throw wrong()
  }
  async leave(req: IncomingMessage, res: ServerResponse) {
    await body(req, nothing)
    const access = readOwner(req, this.#secure)
    const ended = access ? await this.#auth.leave(access) : true
    writeOwner(res, this.#secure, null)
    return { left: true, ended }
  }
}
