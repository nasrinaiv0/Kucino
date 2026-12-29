import { createPrivateKey, type KeyObject, sign } from 'node:crypto'
import { z } from 'zod'
import { APP, GROUP } from '../../../packages/contracts/shop.ts'
import { StoreError } from '../storage/errors.ts'
import type { Play } from './google.ts'

const away = () => new StoreError(503, 'shop_unavailable')
const TOKENS = 'https://oauth2.googleapis.com/token'
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${APP}/purchases`
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher'
const LIMIT = 6000
const granted = z.looseObject({ access_token: z.string().min(10).max(4000), expires_in: z.int().positive() })
const token = /^[A-Za-z0-9._-]{20,2000}$/

export type Account = { email: string; key: KeyObject }
type Fetch = (url: string, init: RequestInit) => Promise<Response>

/** The service account from the server's settings, or nothing when either part cannot be used. */
export function readAccount(email: string | undefined, key: string | undefined): Account | null {
  if (!email || !key || !z.email().max(254).safeParse(email).success) return null
  try {
    // Hosts keep line ends in a setting as the two letters `\n`.
    const found = createPrivateKey(key.replaceAll('\\n', '\n'))
    const { modulusLength = 0 } = found.asymmetricKeyDetails ?? {}
    return found.asymmetricKeyType === 'rsa' && modulusLength >= 2048 ? { email, key: found } : null
  } catch {
    return null
  }
}

const text = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

/**
 * Google's Play Developer API, asked as the owner's service account. Every request goes to one
 * of two fixed addresses of Google's, follows no redirect and waits six seconds at most. What it
 * throws says nothing of what was sent or what came back, and nothing is printed.
 */
export class PlayApi implements Play {
  #account: Account
  #fetch: Fetch
  #now: () => number
  #pass: { value: string; until: number } | null = null

  constructor(account: Account, fetcher: Fetch = fetch, now: () => number = Date.now) {
    this.#account = account
    this.#fetch = fetcher
    this.#now = now
  }

  async #ask(url: string, init: RequestInit) {
    try {
      return await this.#fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(LIMIT) })
    } catch {
      throw away()
    }
  }

  /** A short-lived pass, signed here with the account's key and exchanged at Google. */
  async #access() {
    const now = this.#now()
    if (this.#pass && this.#pass.until > now + 60_000) return this.#pass.value
    const at = Math.floor(now / 1000)
    const claim = `${text({ alg: 'RS256', typ: 'JWT' })}.${text({
      iss: this.#account.email,
      scope: SCOPE,
      aud: TOKENS,
      iat: at,
      exp: at + 600,
    })}`
    const signature = sign('sha256', Buffer.from(claim), this.#account.key).toString('base64url')
    const answer = await this.#ask(TOKENS, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${claim}.${signature}`,
      }).toString(),
    })
    const said = granted.safeParse(answer.ok ? await answer.json().catch(() => null) : null)
    if (!said.success) throw away()
    this.#pass = { value: said.data.access_token, until: now + said.data.expires_in * 1000 }
    return this.#pass.value
  }

  async subscription(purchase: string): Promise<unknown | null> {
    if (!token.test(purchase)) return null
    const answer = await this.#ask(`${API}/subscriptionsv2/tokens/${purchase}`, {
      headers: { authorization: `Bearer ${await this.#access()}`, accept: 'application/json' },
    })
    // Google answers so for a token it never gave out, and for one of another app.
    if (answer.status === 400 || answer.status === 404 || answer.status === 410) return null
    if (!answer.ok) throw away()
    return answer.json().catch(() => {
      throw away()
    })
  }

  async acknowledge(purchase: string): Promise<void> {
    if (!token.test(purchase)) throw away()
    const answer = await this.#ask(`${API}/subscriptions/${GROUP}/tokens/${purchase}:acknowledge`, {
      method: 'POST',
      headers: { authorization: `Bearer ${await this.#access()}`, 'content-type': 'application/json' },
      body: '{}',
    })
    if (!answer.ok) throw away()
  }
}
