import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import { addCookie } from './account/cookies.ts'
import { digest } from './media.ts'
import { StoreError } from './store.ts'

/**
 * The one stylesheet the glass kit (@moerat/liquid-glass 0.1.0) writes into the page, named by
 * the hash of its exact text. No other style written into the page is allowed. The browser
 * tests fail if the installed kit stops matching it, so an upgrade cannot widen this unseen.
 */
const GLASS_STYLE = 'sha256-9CHabLG2hoIOO6WdFXUPvuabcCS8uHb4NXfTfkrp/5I='

/** Sent with every answer, by this server and by the web host that serves the pages. */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': [
    "default-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    // Only the video tutorial player, loaded after a press.
    'frame-src https://www.youtube-nocookie.com',
    "frame-ancestors 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    // The glass kit draws in a worker that it builds from its own code (GLASS_STYLE above).
    "worker-src 'self' blob:",
    "connect-src 'self' blob:",
    `style-src 'self' '${GLASS_STYLE}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data:",
  ].join('; '),
}
const LOCAL = ['127.0.0.1', 'localhost', '[::1]']

/** `hosts` names the addresses of a hosted copy, which is only reached over HTTPS. */
export function guard(req: IncomingMessage, res: ServerResponse, hosts: readonly string[] | null = null) {
  res.setHeader('Cache-Control', 'private, no-store')
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value)
  const host = req.headers.host
  const raw = req.url ?? ''
  if (
    !host ||
    !(hosts ? hosts.includes(host) : LOCAL.some((name) => host === `${name}:${req.socket.localPort}`)) ||
    !raw.startsWith('/') ||
    raw.startsWith('//') ||
    raw.includes('\\') ||
    raw.length > 1500
  )
    throw new StoreError(403, 'origin')
  const origin = `${hosts ? 'https' : 'http'}://${host}`
  if (req.headers['sec-fetch-site'] === 'cross-site' && raw !== '/') throw new StoreError(403, 'origin')
  // Apple and Google call from their own servers: no page, so no origin and no word of ours, and
  // nothing a browser adds. What they bring is checked by its signature or asked again at Google.
  if (req.method === 'POST' && (raw === '/v1/shop/apple' || raw === '/v1/shop/google')) {
    const browser = ['origin', 'cookie', 'referer', 'sec-fetch-site', 'x-kucino', 'x-kucino-profile']
    if (browser.some((name) => req.headers[name] !== undefined)) throw new StoreError(403, 'origin')
    return new URL(raw, origin)
  }
  // The owner console has a word of its own, so that no page of the app can speak for it.
  const word = raw.startsWith('/owner/') ? 'owner' : 'recipe'
  if (req.method !== 'GET' && (req.headers.origin !== origin || req.headers['x-kucino'] !== word))
    throw new StoreError(403, 'origin')
  return new URL(raw, origin)
}

export async function body<T extends z.ZodType>(
  req: IncomingMessage,
  schema: T,
  most = 8192,
): Promise<z.output<T>> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new StoreError(400, 'content_type')
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > most) throw new StoreError(413, 'too_large')
    chunks.push(chunk)
  }
  try {
    return schema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  } catch {
    throw new StoreError(400, 'invalid_request')
  }
}
export function reply(res: ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(data))
}
export function error(res: ServerResponse, failure: unknown) {
  const e =
    failure instanceof StoreError
      ? failure
      : new StoreError(
          failure instanceof z.ZodError ? 400 : 500,
          failure instanceof z.ZodError ? 'invalid_request' : 'unexpected',
        )
  if (res.headersSent) {
    res.destroy()
    return
  }
  reply(
    res,
    {
      code: e.code,
      message: e.status === 409 ? 'Review changes before retrying.' : 'Request unavailable.',
      details: e.revision ? { revision: e.revision } : {},
      request_id: randomUUID(),
      retryable: e.status === 429 || e.status === 503,
    },
    e.status,
  )
}

const WEEK = 7 * 86400000
const COOKIE = 'Path=/; HttpOnly; SameSite=Strict'

// Disposable local profiles. No IdP, passwords or ability to choose an account id.
export class Profiles {
  #active = new Map<string, { id: string; until: number }>()
  #directory: string | null
  constructor(dir: string | null) {
    this.#directory = dir
    if (dir) mkdirSync(dir, { mode: 0o700, recursive: true })
  }
  #file(key: string) {
    return `${this.#directory}/${key}`
  }
  token(req: IncomingMessage) {
    const cookie = req.headers.cookie?.match(/(?:^|; )kucino=([a-f0-9]{64})(?:;|$)/)
    return cookie ? digest(cookie[1] ?? '') : null
  }
  session(req: IncomingMessage) {
    const key = this.token(req)
    if (!key) return null
    const record = this.#directory
      ? existsSync(this.#file(key))
        ? JSON.parse(readFileSync(this.#file(key), 'utf8'))
        : null
      : this.#active.get(key)
    return record && record.until > Date.now() ? { id: String(record.id), until: Number(record.until) } : null
  }
  actor(req: IncomingMessage) {
    return this.session(req)?.id ?? null
  }
  open(res: ServerResponse): string {
    const id = randomUUID(),
      raw = randomBytes(32).toString('hex'),
      key = digest(raw)
    const record = { id, until: Date.now() + WEEK }
    if (this.#directory) writeFileSync(this.#file(key), JSON.stringify(record), { mode: 0o600, flag: 'wx' })
    else this.#active.set(key, record)
    addCookie(res, `kucino=${raw}; ${COOKIE}; Max-Age=${WEEK / 1000}`)
    return id
  }
  close(req: IncomingMessage, res: ServerResponse) {
    const key = this.token(req)
    if (key) {
      this.#active.delete(key)
      if (this.#directory && existsSync(this.#file(key))) unlinkSync(this.#file(key))
    }
    addCookie(res, `kucino=; ${COOKIE}; Max-Age=0`)
  }
}

/**
 * Profiles for the hosted copy, where several short-lived servers may answer one person. The id
 * comes from the random key in the person's own cookie, so every server reaches the same one, none
 * has to remember it, and nobody can choose somebody else's without their key.
 */
export class HostedProfiles extends Profiles {
  constructor() {
    super(null)
  }
  override session(req: IncomingMessage) {
    const key = this.token(req)
    return key ? { id: hostedId(key), until: Date.now() + WEEK } : null
  }
  override open(res: ServerResponse): string {
    const raw = randomBytes(32).toString('hex')
    addCookie(res, `kucino=${raw}; ${COOKIE}; Secure; Max-Age=${WEEK / 1000}`)
    return hostedId(digest(raw))
  }
}
// Hashed once more under its own name, so an id says nothing about the key it came from.
function hostedId(key: string) {
  const hex = digest(`kucino profile ${key}`)
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join(
    '-',
  )
}
