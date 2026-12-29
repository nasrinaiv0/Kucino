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
const entering = z.strictObject({ email: address, password: z.string().min(1).max(256) })
const code = z.strictObject({ code: z.string().regex(/^[0-9]{6}$/) })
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
  #keep(res: ServerResponse, owner: Owner, step: Step): Me {
    writeOwner(res, this.#secure, owner.access, owner.expires - this.#now())
    return { step, email: owner.email, until: owner.expires }
  }
  async #checked(access: string | null): Promise<Owner | null> {
    const claims = access ? await this.#keys.check(access, this.#now()) : null
    return access && claims ? { ...claims, access } : null
  }
  async #step(owner: Owner): Promise<Step> {
    const factors = await this.#auth.factors(owner.access, owner.id)
    if (!factors) throw signIn()
    return factors.verified ? 'verify' : 'enrol'
  }

  /**
   * Address and password. A wrong password, an address nobody has, and a right password of
   * somebody who is no owner get the same answer after the same wait: nobody learns from here
   * who the owners are. A person who is no owner is signed out again at once.
   */
  async enter(req: IncomingMessage, res: ServerResponse, caller: string): Promise<Me> {
    const { email, password } = await body(req, entering)
    const who = email.trim().toLowerCase()
    this.#brake.take('enter', 'everybody', 120, QUARTER)
    this.#brake.take('enter by', caller, 10, QUARTER)
    this.#brake.take('enter as', who, 5, QUARTER)
    const until = performance.now() + this.#pace
    const found = await (async () => {
      const owner = await this.#checked(await this.#auth.enter(who, password))
      if (!owner) return null
      if (await new OwnerRows(this.project, owner.access).known()) return owner
      void this.#auth.leave(owner.access)
      return null
    })().finally(() => sleep(Math.max(0, until - performance.now())))
    if (!found) throw wrong()
    this.#brake.back('enter by', caller)
    this.#brake.back('enter as', who)
    return this.#keep(res, found, await this.#step(found))
  }
  /** Where this sign-in stands. With the second factor behind it, the database is asked whether it still lets in. */
  async me(req: IncomingMessage, res: ServerResponse): Promise<Me> {
    const owner = await this.who(req, res)
    const rows = new OwnerRows(this.project, owner.access)
    if (owner.aal === 'aal2') {
      await rows.settings()
      return { step: 'in', email: owner.email, until: owner.expires }
    }
    if (!(await rows.known())) throw new StoreError(403, 'no_owner')
    return { step: await this.#step(owner), email: owner.email, until: owner.expires }
  }
  /**
   * The first time only: a secret for the authenticator app, as a picture and as text. It counts
   * once a code made from it was given (`verify`). Whoever has a confirmed factor gets no second
   * one here: a password alone must not be enough to replace it.
   */
  async enrol(req: IncomingMessage, res: ServerResponse): Promise<Enrolment> {
    await body(req, nothing)
    const owner = await this.who(req, res)
    if (!(await new OwnerRows(this.project, owner.access).known())) throw new StoreError(403, 'no_owner')
    this.#brake.take('enrol', owner.id, 5, 4 * QUARTER)
    const factors = await this.#auth.factors(owner.access, owner.id)
    if (!factors) throw signIn()
    if (factors.verified) throw new StoreError(409, 'enrolled')
    for (const begun of factors.open) await this.#auth.drop(owner.access, begun)
    const { qr, secret } = await this.#auth.enrol(owner.access)
    return { qr, secret }
  }
  /** The code. A right one gives the sign-in that the database lets in. */
  async verify(req: IncomingMessage, res: ServerResponse, caller: string): Promise<Me> {
    const given = await body(req, code)
    const owner = await this.who(req, res)
    this.#brake.take('code by', caller, 20, QUARTER)
    this.#brake.take('code of', owner.id, 5, QUARTER)
    const factors = await this.#auth.factors(owner.access, owner.id)
    if (!factors) throw signIn()
    const factor = factors.verified ?? factors.open.at(-1)
    if (!factor) throw new StoreError(409, 'not_enrolled')
    const now = await this.#checked(await this.#auth.verify(owner.access, factor, given.code))
    if (!now || now.id !== owner.id || now.aal !== 'aal2') throw wrong()
    this.#brake.forget('code of', owner.id)
    return this.#keep(res, now, 'in')
  }
  async leave(req: IncomingMessage, res: ServerResponse) {
    await body(req, nothing)
    const access = readOwner(req, this.#secure)
    const ended = access ? await this.#auth.leave(access) : true
    writeOwner(res, this.#secure, null)
    return { left: true, ended }
  }
}
