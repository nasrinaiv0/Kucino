import { z } from 'zod'
import { StoreError } from '../storage/errors.ts'
import type { Project } from './project.ts'
import { type Answer, ask, away } from './wire.ts'

/** What the project hands out for a sign-in. Both tokens go into cookies and nowhere else. */
export type Session = { access: string; refresh: string }
const session = z
  .object({
    access_token: z.string().regex(/^[A-Za-z0-9._-]{20,4096}$/),
    refresh_token: z.string().regex(/^[A-Za-z0-9._-]{6,512}$/),
  })
  .transform(({ access_token, refresh_token }) => ({ access: access_token, refresh: refresh_token }))
const user = z.object({ id: z.uuid() })

/** Signing in by a code sent to an address: the four calls to `/auth/v1`, and nothing else of it. */
export class Auth {
  #project: Project
  constructor(project: Project) {
    this.#project = project
  }
  #post(path: string, body: unknown, token?: string) {
    return ask(this.#project, `/auth/v1/${path}`, { method: 'POST', body, token })
  }

  /** The keys that tokens are signed with. */
  keys(): Promise<Answer> {
    return ask(this.#project, '/auth/v1/.well-known/jwks.json')
  }

  /**
   * Has a code sent. Whoever asks learns the same about every address: that it was sent, or that
   * no mail goes out just now. Whether the address was known before is never looked at.
   */
  async send(email: string): Promise<void> {
    const { status } = await this.#post('otp', { email, create_user: true }).catch(() => ({ status: 503 }))
    if (status === 429) throw new StoreError(429, 'too_soon')
    if (status >= 500) throw new StoreError(503, 'mail_unavailable')
  }

  /** The session for a right code, nothing for a wrong or an old one. The project does not say which. */
  async enter(email: string, code: string): Promise<Session | null> {
    const { status, body } = await this.#post('verify', { type: 'email', email, token: code })
    if (status === 429) throw new StoreError(429, 'too_soon')
    if (status >= 500) throw away()
    const read = status === 200 ? session.safeParse(body) : null
    if (status === 200 && !read?.success) throw away()
    return read?.data ?? null
  }

  /** A new pair for the one that is running out. Nothing when the old pair is no longer good. */
  async renew(refresh: string): Promise<Session | null> {
    const { status, body } = await this.#post('token?grant_type=refresh_token', { refresh_token: refresh })
    if (status === 429 || status >= 500) throw away()
    const read = status === 200 ? session.safeParse(body) : null
    if (status === 200 && !read?.success) throw away()
    return read?.data ?? null
  }

  /** This device only. That the project is away is no reason to stay signed in here. */
  async leave(access: string): Promise<void> {
    await this.#post('logout?scope=local', undefined, access).catch(() => null)
  }

  /** Whether the person of a token is still there. A token outlives a deleted account by an hour. */
  async there(access: string, id: string): Promise<boolean> {
    const { status, body } = await ask(this.#project, '/auth/v1/user', { token: access })
    if (status === 429 || status >= 500) throw away()
    return status === 200 && user.safeParse(body).data?.id === id
  }
}
