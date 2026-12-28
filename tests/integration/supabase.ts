/**
 * A stand-in for the owner's Supabase project, for tests only: a small server on this machine.
 * It signs real ES256 tokens with a key of its own, "mails" codes into a map, and keeps rows by
 * the rules of supabase/migrations (whose own test, on a real Postgres, is tests/storage).
 * It knows nothing of the real project: no address, no key.
 */
import { createHmac, generateKeyPairSync, type KeyObject, randomBytes, randomUUID, sign } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type IncomingMessage } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { type Call, memoryRows, type Reply } from './supabase-rows.ts'

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
type Pair = { access_token: string; refresh_token: string; expires_in: number; token_type: 'bearer' }
type Refresh = { user: string; session: string; used: { at: number; next: Pair } | null }
export type Asked = { method: string; path: string; prefer: string; body: string }

type Options = {
  /** Who keeps the rows. In memory unless a test brings a real Postgres. */
  rows?: (call: Call) => Reply | Promise<Reply>
  /** Told of every new person, for a keeper that has to know them. */
  born?: (id: string) => void
}
export async function standIn({ rows = memoryRows().ask, born }: Options = {}) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const kid = randomUUID()
  const key = `sb_publishable_${randomBytes(18).toString('base64url')}`
  const users = new Map<string, string>()
  const issued = new Set<string>()
  const refreshes = new Map<string, Refresh>()
  const codes = new Map<string, string>()
  const it = {
    origin: '',
    key,
    /** The codes that were "mailed", by address. */
    mail: codes,
    /** Every request that came, to look at afterwards. */
    asked: [] as Asked[],
    /** Away: no request gets an answer. */
    down: false,
    /** Asleep: every request is taken and none is answered, until the test closes the server. */
    asleep: false,
    /** Seconds an access token lives. */
    life: 3600,
    /** Seconds an old refresh token may be shown again, as on Supabase. */
    reuse: 10,
    /** Makes sending to an address slow, to see that nobody can tell by the time. */
    slow: new Map<string, number>(),
    /** Addresses the project cannot mail: asking for a code for one of them alone is answered 500. */
    bounce: new Set<string>(),
    /** Answers every request to a path that begins so with this status, whatever was asked. */
    refuse: new Map<string, number>(),
    /** Other keys the project publishes before its own, of kinds Kucino may not know. */
    otherKeys: [] as unknown[],
    /** How a sign-in is said to have happened. */
    method: 'otp',
    /** A token as this project would sign it, with anything changed that a forger might change. */
    token(
      claims: Record<string, unknown>,
      head: Record<string, unknown> = {},
      by: KeyObject | string = privateKey,
    ) {
      const now = Math.floor(Date.now() / 1000)
      const all = {
        ...{ iss: `${it.origin}/auth/v1`, aud: 'authenticated', role: 'authenticated', iat: now },
        ...{ exp: now + it.life, is_anonymous: false, amr: [{ method: it.method, timestamp: now }] },
        ...claims,
      }
      const signed = `${b64({ alg: 'ES256', typ: 'JWT', kid, ...head })}.${b64(all)}`
      if (typeof by === 'string')
        return `${signed}.${createHmac('sha256', by).update(signed).digest('base64url')}`
      const made = `${signed}.${sign('sha256', Buffer.from(signed), { key: by, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`
      if (by === privateKey) issued.add(made)
      return made
    },
    publicPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    id: (email: string) => users.get(email),
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
  const pair = (user: string, email: string, session: string): Pair => {
    const refresh_token = randomBytes(9).toString('base64url')
    refreshes.set(refresh_token, { user, session, used: null })
    const access_token = it.token({ sub: user, email, session_id: session })
    return { access_token, refresh_token, expires_in: it.life, token_type: 'bearer' }
  }
  const emailOf = (id: string) => [...users].find(([, user]) => user === id)?.[0]
  // Only tokens this server signed with its own key are taken, as long as they live.
  const read = (token: string) => {
    if (!issued.has(token)) return null
    const said = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString())
    return said.exp * 1000 > Date.now() ? (said as { sub: string; session_id: string }) : null
  }
  const auth = async (path: string, body: Record<string, unknown>, bearer: string): Promise<Reply> => {
    if (path === '/auth/v1/.well-known/jwks.json')
      return {
        status: 200,
        body: {
          keys: [...it.otherKeys, { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' }],
        },
      }
    if (path === '/auth/v1/otp') {
      const email = String(body.email)
      await sleep(it.slow.get(email) ?? 0)
      if (it.bounce.has(email)) return { status: 500, body: { code: 500, error_code: 'unexpected_failure' } }
      if (!users.has(email)) {
        const id = randomUUID()
        users.set(email, id)
        born?.(id)
      }
      codes.set(email, String(10000000 + Math.floor(Math.random() * 90000000)))
      return { status: 200, body: {} }
    }
    if (path === '/auth/v1/verify') {
      const email = String(body.email)
      const user = users.get(email)
      if (!user || body.type !== 'email' || codes.get(email) !== body.token)
        return {
          status: 403,
          body: { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' },
        }
      codes.delete(email)
      const made = pair(user, email, randomUUID())
      return { status: 200, body: { ...made, user: { id: user, email } } }
    }
    if (path === '/auth/v1/token?grant_type=refresh_token') {
      const old = refreshes.get(String(body.refresh_token))
      const email = old && emailOf(old.user)
      if (!old || !email) return { status: 400, body: { error_code: 'refresh_token_not_found' } }
      if (old.used && Date.now() - old.used.at <= it.reuse * 1000) return { status: 200, body: old.used.next }
      if (old.used) {
        // Shown again too late: somebody may have stolen it, so the whole sign-in ends.
        for (const [token, { session }] of refreshes) if (session === old.session) refreshes.delete(token)
        return { status: 400, body: { error_code: 'refresh_token_already_used' } }
      }
      const next = pair(old.user, email, old.session)
      old.used = { at: Date.now(), next }
      return { status: 200, body: next }
    }
    const who = read(bearer)
    const alive =
      who && emailOf(who.sub) && [...refreshes.values()].some(({ session }) => session === who.session_id)
    if (path === '/auth/v1/logout?scope=local') {
      for (const [token, { session }] of refreshes) if (session === who?.session_id) refreshes.delete(token)
      return { status: who ? 204 : 401, body: null }
    }
    if (path === '/auth/v1/user')
      return alive
        ? { status: 200, body: { id: who.sub, email: emailOf(who.sub) } }
        : { status: 403, body: {} }
    if (path === '/auth/v1/elsewhere') return { status: 302, body: null }
    return { status: 404, body: {} }
  }
  const text = async (req: IncomingMessage) => {
    let all = ''
    for await (const chunk of req) all += chunk
    return all
  }
  const server = createServer(async (req, res) => {
    const sent = await text(req)
    const path = req.url ?? ''
    it.asked.push({ method: req.method ?? '', path, prefer: String(req.headers.prefer ?? ''), body: sent })
    if (it.down) return void res.destroy()
    // Never answers. Left open until the test closes the server.
    if (it.asleep || path === '/auth/v1/asleep') return
    const bearer = String(req.headers.authorization ?? '').replace(/^Bearer /, '')
    const body = sent ? JSON.parse(sent) : {}
    let answer: Reply
    const refused = [...it.refuse].find(([begins]) => path.startsWith(begins))?.[1]
    if (refused) answer = { status: refused, body: { message: 'Invalid API key' } }
    else if (req.headers.apikey !== key) answer = { status: 401, body: { message: 'Invalid API key' } }
    else if (path.startsWith('/auth/v1/')) answer = await auth(path, body, bearer)
    else {
      const who = read(bearer)
      const url = new URL(path, it.origin)
      answer = who
        ? await rows({
            ...{
              method: req.method ?? '',
              name: url.pathname.replace('/rest/v1/', ''),
              query: url.searchParams,
            },
            ...{ body, prefer: String(req.headers.prefer ?? ''), me: who.sub, here: !!emailOf(who.sub) },
            gone: () => {
              for (const [email, id] of users) if (id === who.sub) users.delete(email)
            },
          })
        : { status: 401, body: { code: 'PGRST301', message: 'JWT expired' } }
    }
    if (answer.status === 302) res.setHeader('location', 'http://127.0.0.1:9/')
    res.writeHead(answer.status, { 'content-type': 'application/json' })
    res.end(answer.body === null ? '' : JSON.stringify(answer.body))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const at = server.address()
  if (!at || typeof at !== 'object') throw new Error('no address')
  it.origin = `http://127.0.0.1:${at.port}`
  return it
}
export type StandIn = Awaited<ReturnType<typeof standIn>>
