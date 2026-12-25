import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import { digest } from './media.ts'
import { StoreError } from './store.ts'

/**
 * The one stylesheet the glass kit (@moerat/liquid-glass 0.1.0) writes into the page, named by
 * the hash of its exact text. No other style written into the page is allowed. The browser
 * tests fail if the installed kit stops matching it, so an upgrade cannot widen this unseen.
 */
const GLASS_STYLE = 'sha256-9CHabLG2hoIOO6WdFXUPvuabcCS8uHb4NXfTfkrp/5I='

export function guard(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
      "object-src 'none'",
      // Only the video tutorial player, loaded after a press.
      'frame-src https://www.youtube-nocookie.com',
      "frame-ancestors 'none'",
      "script-src 'self' 'wasm-unsafe-eval'",
      // The glass kit draws in a worker that it builds from its own code (GLASS_STYLE below).
      "worker-src 'self' blob:",
      "connect-src 'self' blob:",
      `style-src 'self' '${GLASS_STYLE}'`,
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' blob: data:",
    ].join('; '),
  )
  const host = req.headers.host
  const raw = req.url ?? ''
  if (
    !host ||
    !['127.0.0.1', 'localhost', '[::1]'].some((name) => host === `${name}:${req.socket.localPort}`) ||
    !raw.startsWith('/') ||
    raw.startsWith('//') ||
    raw.includes('\\') ||
    raw.length > 1500
  )
    throw new StoreError(403, 'origin')
  const origin = `http://${host}`
  if (req.headers['sec-fetch-site'] === 'cross-site' && raw !== '/') throw new StoreError(403, 'origin')
  if (req.method !== 'GET' && (req.headers.origin !== origin || req.headers['x-kucino'] !== 'recipe'))
    throw new StoreError(403, 'origin')
  return new URL(raw, origin)
}

export async function body<T extends z.ZodType>(req: IncomingMessage, schema: T): Promise<z.output<T>> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new StoreError(400, 'content_type')
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > 8192) throw new StoreError(413, 'too_large')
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
  open(res: ServerResponse) {
    const id = randomUUID(),
      raw = randomBytes(32).toString('hex'),
      key = digest(raw)
    const record = { id, until: Date.now() + 7 * 86400000 }
    if (this.#directory) writeFileSync(this.#file(key), JSON.stringify(record), { mode: 0o600, flag: 'wx' })
    else this.#active.set(key, record)
    res.setHeader('Set-Cookie', `kucino=${raw}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800`)
    return id
  }
  close(req: IncomingMessage, res: ServerResponse) {
    const key = this.token(req)
    if (key) {
      this.#active.delete(key)
      if (this.#directory && existsSync(this.#file(key))) unlinkSync(this.#file(key))
    }
    res.setHeader('Set-Cookie', 'kucino=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
  }
}
