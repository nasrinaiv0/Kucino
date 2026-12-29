/** A browser of the tests: it keeps cookies as a browser does and says which profile it expects. */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { request } from 'node:http'
import type { Project } from '../../apps/api/account/project.ts'
import { app } from '../../apps/api/server.ts'
import type { PlansTold } from '../../packages/contracts/plan-of.ts'
import type { Settings } from '../../packages/contracts/settings.ts'
import type { StandIn } from './supabase.ts'

/** What `POST /v1/demo` answers, as far as the tests read it. */
export type Opened = {
  account: string
  person: { email: string } | null
  cards: { id: string; version: string }[]
  settings?: Settings
  plans?: PlansTold
}

type After = { after: (done: () => void) => void }
export type Heard = { status: number; json: unknown; text: string; cookies: string[] }

/** A Kucino server with accounts, kept at a stand-in. Asking for a code takes 60 ms here. */
export async function kucino(t: After, project: Project | null, clock?: () => number, pace = 60) {
  // The owner console's page is read from its source: these tests need no build.
  const console = { ownerPages: 'apps/owner', ownerPace: pace }
  const server = app({ db: ':memory:', accounts: project, pace, clock, ...console })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const at = server.address()
  assert(at && typeof at === 'object')
  return `http://127.0.0.1:${at.port}`
}
export const projectOf = (supabase: StandIn): Project => ({ origin: supabase.origin, key: supabase.key })

/** Everything any server answered, to search afterwards for what must never be said. */
export const heard: string[] = []

export function visitor(url: string, from = '') {
  const jar = new Map<string, string>()
  const it = {
    jar,
    /** The profile this page believes it has. Sent with every request once known. */
    profile: '',
    /** Another place to come from than 127.0.0.1, to be somebody else to the server's brakes. */
    from,
    async ask(
      path: string,
      method = 'GET',
      body?: unknown,
      headers: Record<string, string> = {},
    ): Promise<Heard> {
      const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
      const sent = body === undefined ? '' : JSON.stringify(body)
      const at = new URL((headers.at ?? url) + path)
      const { at: _, ...more } = headers
      const answer = await new Promise<{ status: number; text: string; headers: [string, string][] }>(
        (resolve, reject) => {
          const asked = request({
            ...{ host: at.hostname, port: at.port, path: at.pathname + at.search, method },
            // Where the request comes from, as the server sees it. Every 127.x.y.z is this machine.
            ...(it.from ? { localAddress: it.from } : {}),
            headers: {
              ...{ cookie, origin: at.origin, 'x-kucino': 'recipe' },
              ...(it.profile ? { 'x-kucino-profile': it.profile } : {}),
              ...(method === 'GET' ? {} : { 'content-type': 'application/json' }),
              ...(sent ? { 'content-length': Buffer.byteLength(sent) } : {}),
              ...more,
            },
          })
          asked.on('error', reject)
          asked.on('response', async (res) => {
            let text = ''
            for await (const chunk of res) text += chunk
            const all: [string, string][] = []
            for (let n = 0; n < res.rawHeaders.length; n += 2)
              all.push([(res.rawHeaders[n] ?? '').toLowerCase(), res.rawHeaders[n + 1] ?? ''])
            resolve({ status: res.statusCode ?? 0, text, headers: all })
          })
          asked.end(sent)
        },
      )
      const cookies = answer.headers.filter(([name]) => name === 'set-cookie').map(([, value]) => value)
      for (const one of cookies) {
        const [pair = '', ...rest] = one.split('; ')
        const name = pair.slice(0, pair.indexOf('='))
        if (rest.includes('Max-Age=0')) jar.delete(name)
        else jar.set(name, pair.slice(name.length + 1))
      }
      const text = answer.text
      heard.push(text, JSON.stringify(answer.headers.filter(([name]) => name !== 'set-cookie')))
      return { status: answer.status, json: text ? JSON.parse(text) : null, text, cookies }
    },
    /** Opens the page: learns the profile, and who is signed in. */
    async open() {
      const answer = await it.ask('/v1/demo', 'POST', {})
      assert.equal(answer.status, 200, answer.text)
      const said = answer.json as Opened
      it.profile = said.account
      return said
    },
    /** Asks for a code, reads it from the stand-in's mail, and enters it. */
    async signIn(supabase: StandIn, email: string) {
      assert.equal((await it.ask('/v1/account/code', 'POST', { email })).status, 200)
      const entered = await it.ask('/v1/account/enter', 'POST', { email, code: supabase.mail.get(email) })
      assert.equal(entered.status, 200, entered.text)
      // From here on the page is that person, and has to say so.
      it.profile = (entered.json as { account: string }).account
      return it.open()
    },
  }
  return it
}
