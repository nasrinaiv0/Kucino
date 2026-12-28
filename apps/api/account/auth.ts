import { z } from 'zod'
import { StoreError } from '../storage/errors.ts'
import { ACCESS, REFRESH } from './cookies.ts'
import type { Project } from './project.ts'
import { type Answer, ask, away } from './wire.ts'

/** What the project hands out for a sign-in. Both tokens go into cookies and nowhere else. */
export type Session = { access: string; refresh: string }
const session = z
  .object({ access_token: z.string().max(4096).regex(ACCESS), refresh_token: z.string().regex(REFRESH) })
  .transform(({ access_token, refresh_token }) => ({ access: access_token, refresh: refresh_token }))
const user = z.object({ id: z.uuid() })
const pairOf = (body: unknown) => {
  const read = session.safeParse(body)
  if (!read.success) throw away()
  return read.data
}

/**
 * Signing in by a code sent to an address: the calls to `/auth/v1`, and nothing else of it.
 *
 * Each call knows the ONE answer that means "no": every other answer it does not expect, such as
 * `401 Invalid API key` after the owner changed the key, means "cannot be found out just now".
 * Taking those for a "no" would sign everybody out for a mistake in the configuration.
 */
export class Auth {
  #project: Project
  constructor(project: Project) {
    this.#project = project
  }
  #post(path: string, body: unknown, token?: string, limit?: number) {
    return ask(this.#project, `/auth/v1/${path}`, { method: 'POST', body, token, limit })
  }

  /** The keys that tokens are signed with. */
  keys(): Promise<Answer> {
    return ask(this.#project, '/auth/v1/.well-known/jwks.json')
  }

  /**
   * Has a code sent. Whoever asks learns the same about every address: that it was sent, or that
   * no mail goes out just now. Whether the address was known before is never looked at.
   *
   * "No mail just now" is said only for answers that cannot depend on the address: the project is
   * away, or it does not take Kucino's key. Every other refusal may depend on it (an address asked
   * for a moment ago by somebody else, one that may not sign up), so it is not passed on.
   */
  async send(email: string): Promise<void> {
    const { status } = await this.#post('otp', { email, create_user: true }).catch(() => ({ status: 503 }))
    if (status === 401 || status === 404 || status >= 500) throw new StoreError(503, 'mail_unavailable')
  }

  /** The session for a right code, nothing for a wrong or an old one. The project does not say which. */
  async enter(email: string, code: string): Promise<Session | null> {
    const { status, body } = await this.#post('verify', { type: 'email', email, token: code })
    if (status === 429) throw new StoreError(429, 'too_soon')
    if (status === 400 || status === 403) return null
    if (status !== 200) throw away()
    return pairOf(body)
  }

  /**
   * A new pair for the one that is running out. Nothing when the old pair is no longer good, and
   * "braked" when the project says that Kucino asks too often: that is about whoever made
   * Kucino ask, and no sign that the project is away.
   */
  async renew(refresh: string): Promise<Session | null | 'braked'> {
    const { status, body } = await this.#post('token?grant_type=refresh_token', { refresh_token: refresh })
    if (status === 400) return null
    if (status === 429) return 'braked'
    if (status !== 200) throw away()
    return pairOf(body)
  }

  /**
   * Ends this sign-in at the project, on this device only. Tried twice when the project does not
   * answer, and not for long: the person is waiting. Says whether the project confirmed it.
   * Without that, a copy of the stay cookie goes on working.
   */
  async leave(access: string): Promise<boolean> {
    for (let tries = 0; tries < 2; tries++) {
      const status = await this.#post('logout?scope=local', undefined, access, 2000).then(
        (answer) => answer.status,
        () => 503,
      )
      if (status >= 200 && status < 300) return true
      if (status !== 429 && status < 500) return false
    }
    return false
  }

  /** Whether the sign-in of a token is still there. A token outlives its sign-in by up to an hour. */
  async there(access: string, id: string): Promise<boolean> {
    const { status, body } = await ask(this.#project, '/auth/v1/user', { token: access })
    if (status === 403) return false
    const read = status === 200 ? user.safeParse(body) : null
    if (!read?.success) throw away()
    return read.data.id === id
  }
}
