import { z } from 'zod'
import { ACCESS } from '../account/cookies.ts'
import type { Project } from '../account/project.ts'
import { ask, away } from '../account/wire.ts'
import { StoreError } from '../storage/errors.ts'

const token = z.object({ access_token: z.string().max(4096).regex(ACCESS) })
const failure = z.object({ error_code: z.string().max(80).optional(), code: z.unknown().optional() })
const factor = z.object({
  id: z.uuid(),
  factor_type: z.string().max(20).optional(),
  status: z.string().max(20).optional(),
})
const user = z.object({ id: z.uuid(), factors: z.array(z.unknown()).max(40).nullish() })
const enrolled = z.object({
  id: z.uuid(),
  totp: z.object({
    // A picture as text. It is passed on only if it is one SVG element and holds no script.
    qr_code: z.string().max(60_000),
    secret: z.string().regex(/^[A-Z2-7]{16,128}$/),
  }),
})
const challenged = z.object({ id: z.uuid() })
const tooSoon = () => new StoreError(429, 'too_soon')
/** What the project calls a wrong address or password, and a password sign-in that may not be. */
const WRONG = ['invalid_credentials', 'email_not_confirmed', 'user_banned', 'email_provider_disabled']
const WRONG_CODE = ['mfa_verification_failed', 'mfa_challenge_expired', 'mfa_factor_not_found']
const svg = /^<svg[ >].*<\/svg>\s*$/s

export type Factors = { verified: string | null; open: string[] }

/**
 * The owner's sign-in at the project: address and password, then a code from an authenticator
 * app. Only the calls to `/auth/v1`, with the publishable key and the owner's own token.
 *
 * As in the app's own sign-in (account/auth.ts), each call knows the answers that mean "no";
 * anything it does not expect means "cannot be found out just now".
 */
export class OwnerAuth {
  #project: Project
  constructor(project: Project) {
    this.#project = project
  }
  #call(path: string, method: string, body?: unknown, access?: string) {
    return ask(this.#project, `/auth/v1/${path}`, { method, body, token: access })
  }
  keys() {
    return ask(this.#project, '/auth/v1/.well-known/jwks.json')
  }
  /** The token for a right address and password, nothing for a wrong one. */
  async enter(email: string, password: string): Promise<string | null> {
    const { status, body } = await this.#call('token?grant_type=password', 'POST', { email, password })
    if (status === 429) throw tooSoon()
    if (status === 200) {
      const read = token.safeParse(body)
      if (!read.success) throw away()
      return read.data.access_token
    }
    const said = failure.safeParse(body).data?.error_code ?? ''
    if (status === 400 && WRONG.includes(said)) return null
    throw away()
  }
  /** The second factors of whoever holds this token. Nothing: the sign-in is over. */
  async factors(access: string, id: string): Promise<Factors | null> {
    const { status, body } = await this.#call('user', 'GET', undefined, access)
    if (status === 401 || status === 403) return null
    const read = status === 200 ? user.safeParse(body) : null
    if (!read?.success || read.data.id !== id) throw away()
    const all = (read.data.factors ?? []).flatMap((one) => {
      const { data } = factor.safeParse(one)
      return data && (data.factor_type ?? 'totp') === 'totp' ? [data] : []
    })
    return {
      verified: all.find(({ status: state }) => state === 'verified')?.id ?? null,
      open: all.filter(({ status: state }) => state !== 'verified').map(({ id: one }) => one),
    }
  }
  /** A new authenticator secret, not yet confirmed by a code. */
  async enrol(access: string): Promise<{ id: string; qr: string; secret: string }> {
    const asked = {
      factor_type: 'totp',
      friendly_name: `Kucino ${Date.now().toString(36)}`,
      issuer: 'Kucino',
    }
    const { status, body } = await this.#call('factors', 'POST', asked, access)
    if (status === 429) throw tooSoon()
    const read = status === 200 || status === 201 ? enrolled.safeParse(body) : null
    if (!read?.success) throw away()
    const { id, totp } = read.data
    const qr = totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, '').trim()
    if (!svg.test(qr) || /<script|<foreignObject|\son[a-z]+\s*=|javascript:/i.test(qr)) throw away()
    return { id, qr, secret: totp.secret }
  }
  /** Takes away a factor that was begun and never confirmed. Best effort. */
  async drop(access: string, id: string): Promise<void> {
    await this.#call(`factors/${id}`, 'DELETE', undefined, access).catch(() => null)
  }
  /** The token with the second factor behind it for a right code, nothing for a wrong or old one. */
  async verify(access: string, id: string, code: string): Promise<string | null> {
    const asked = await this.#call(`factors/${id}/challenge`, 'POST', {}, access)
    if (asked.status === 429) throw tooSoon()
    const challenge = asked.status === 200 || asked.status === 201 ? challenged.safeParse(asked.body) : null
    if (!challenge?.success) throw away()
    const sent = { challenge_id: challenge.data.id, code }
    const { status, body } = await this.#call(`factors/${id}/verify`, 'POST', sent, access)
    if (status === 429) throw tooSoon()
    if (status === 200) {
      const read = token.safeParse(body)
      if (!read.success) throw away()
      return read.data.access_token
    }
    const said = failure.safeParse(body).data?.error_code ?? ''
    if ((status === 400 || status === 422 || status === 404) && WRONG_CODE.includes(said)) return null
    throw away()
  }
  /** Ends this sign-in at the project. Says whether the project confirmed it. */
  async leave(access: string): Promise<boolean> {
    const status = await this.#call('logout?scope=local', 'POST', undefined, access).then(
      (answer) => answer.status,
      () => 503,
    )
    return status >= 200 && status < 300
  }
}
