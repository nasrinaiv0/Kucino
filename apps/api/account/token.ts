import { createPublicKey, type KeyObject, verify } from 'node:crypto'
import { z } from 'zod'
import type { Project } from './project.ts'
import { type Answer, away } from './wire.ts'

/** What a checked token says. Nothing else in it is believed, least of all `user_metadata`. */
export type Claims = {
  id: string
  email: string
  /** In milliseconds. */
  expires: number
  /** Whether this very sign-in was by a code sent to the address, and not in some other way. */
  byCode: boolean
  /** The sign-in this token belongs to, which it keeps when renewed. */
  session: string | null
}

// A fixed list. `none` and anything signed with a shared secret (HS256) are not in it.
const head = z.object({ alg: z.enum(['ES256', 'RS256']), kid: z.string().min(1).max(200) })
const said = z.object({
  iss: z.string(),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.int().positive(),
  sub: z.uuid(),
  role: z.literal('authenticated'),
  email: z.email().max(254),
  is_anonymous: z.boolean().optional(),
  amr: z.array(z.object({ method: z.string() })).optional(),
  session_id: z.uuid().optional(),
})
const published = z.object({ keys: z.array(z.unknown()).max(64) })
const usable = z.looseObject({ kid: z.string().min(1).max(200), kty: z.enum(['EC', 'RSA']) })
const part = /^[A-Za-z0-9_-]+$/
const AGAIN = 60_000

function fits(alg: 'ES256' | 'RS256', key: KeyObject) {
  const { namedCurve, modulusLength = 0 } = key.asymmetricKeyDetails ?? {}
  return alg === 'ES256'
    ? key.asymmetricKeyType === 'ec' && namedCurve === 'prime256v1'
    : key.asymmetricKeyType === 'rsa' && modulusLength >= 2048
}
/**
 * The keys of a published list that this code can check a token with. The list is read key by
 * key: one of another kind, or a broken one, is left out and does not cost the others.
 */
function readable(body: unknown) {
  const keys = new Map<string, KeyObject>()
  for (const one of published.parse(body).keys) {
    const jwk = usable.safeParse(one)
    if (!jwk.success) continue
    try {
      const key = createPublicKey({ key: jwk.data, format: 'jwk' })
      if (fits('ES256', key) || fits('RS256', key)) keys.set(jwk.data.kid, key)
    } catch {
      // Not a key after all.
    }
  }
  return keys
}

/**
 * Checks an access token here, with the keys the project publishes: signature, who issued it, for
 * whom, until when, and that it names a person. Asking the project "is this token good?" on every
 * request would be slow, and would sign everybody out whenever the project sleeps.
 */
export class Keys {
  #project: Project
  #fetch: () => Promise<Answer>
  #keys = new Map<string, KeyObject>()
  #asked = -Infinity
  #asking: Promise<void> | null = null

  constructor(project: Project, fetch: () => Promise<Answer>) {
    this.#project = project
    this.#fetch = fetch
  }

  /** At most once a minute, however many unknown keys are shown: a forger cannot make it ask. */
  async #refresh(now: number) {
    if (now - this.#asked < AGAIN) return
    this.#asked = now
    this.#asking ??= this.#fetch()
      .then(({ status, body }) => {
        if (status !== 200) throw away()
        const keys = readable(body)
        // A list without one usable key is an answer that cannot be read: the old keys stay.
        if (!keys.size) throw away()
        this.#keys = keys
      })
      .catch(() => {
        // Keys already known go on being used. It is tried again in five seconds, not at once.
        this.#asked = now - AGAIN + 5000
      })
      .finally(() => {
        this.#asking = null
      })
    await this.#asking
  }

  /**
   * The claims of a good token, or nothing. Throws only when the keys cannot be had at all.
   *
   * With `wait` false nobody waits for the project: a token signed with a key that is not here yet
   * cannot be told just now ("away"), and the keys are fetched for the next one meanwhile. That is
   * for what everybody may have, on a server that has just started before a project that sleeps.
   */
  async check(token: string, now: number, wait = true): Promise<Claims | null> {
    const [first = '', second = '', third = '', ...rest] = token.split('.')
    if (rest.length || token.length > 4096 || ![first, second, third].every((one) => part.test(one)))
      return null
    const read = (text: string): unknown => {
      try {
        return JSON.parse(Buffer.from(text, 'base64url').toString('utf8'))
      } catch {
        return null
      }
    }
    const header = head.safeParse(read(first))
    if (!header.success) return null
    const { alg, kid } = header.data
    if (!this.#keys.has(kid)) {
      const fetched = this.#asking ?? this.#refresh(now)
      if (!wait) throw away()
      await fetched
    }
    // Without any key nobody can be told from a forger: that is "away", not "wrong".
    if (!this.#keys.size) throw away()
    const key = this.#keys.get(kid)
    if (!key || !fits(alg, key)) return null
    const signature = Buffer.from(third, 'base64url')
    const signed = Buffer.from(`${first}.${second}`)
    const good =
      alg === 'ES256'
        ? signature.length === 64 && verify('sha256', signed, { key, dsaEncoding: 'ieee-p1363' }, signature)
        : verify('sha256', signed, key, signature)
    const claims = good ? said.safeParse(read(second)) : null
    if (!claims?.success) return null
    const { iss, aud, exp, sub, email, is_anonymous, amr, session_id } = claims.data
    if (
      iss !== `${this.#project.origin}/auth/v1` ||
      ![aud].flat().includes('authenticated') ||
      exp * 1000 <= now ||
      is_anonymous === true
    )
      return null
    return {
      id: sub,
      email: email.trim().toLowerCase(),
      expires: exp * 1000,
      byCode: amr?.some(({ method }) => method === 'otp') ?? false,
      session: session_id ?? null,
    }
  }
}
