/**
 * The shop's addresses on a hosted copy, and the plan the server remembers for a minute.
 * The stores and the table are stand-ins made here.
 */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request as open } from 'node:http'
import { test } from 'node:test'
import type { Signed } from '../../apps/api/account/door.ts'
import { Standings } from '../../apps/api/account/standing.ts'
import { app } from '../../apps/api/server.ts'
import { MemoryLedger } from '../../apps/api/shop/ledger.ts'
import { Shop } from '../../apps/api/shop/shop.ts'
import { DEFAULTS } from '../../packages/contracts/settings.ts'
import { ANA, authority, notice, transaction } from '../unit/shop-made.ts'

const HOST = 'kucino.example'
const apple = authority()
type After = { after: (done: () => void) => void }
const today = (more: Record<string, unknown> = {}) =>
  transaction({ signedDate: Date.now() - 1000, expiresDate: Date.now() + 86_400_000, ...more })

async function hosted(t: After, changed: string[]) {
  const ledger = new MemoryLedger()
  const shopOf = (tell: (person: string) => void) =>
    new Shop(ledger, null, {
      roots: apple.roots,
      changed(person) {
        changed.push(person)
        tell(person)
      },
    })
  const server = app({ db: ':memory:', hosts: [HOST], shopOf })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const at = server.address()
  assert(at && typeof at === 'object')
  const call = (path: string, body: object, headers: Record<string, string> = {}) =>
    new Promise<string>((resolve, reject) => {
      const sent = JSON.stringify(body)
      const asked = open({
        ...{ host: '127.0.0.1', port: at.port, path, method: 'POST' },
        headers: {
          ...{ host: HOST, 'content-type': 'application/json', 'content-length': Buffer.byteLength(sent) },
          ...headers,
        },
      })
      asked.on('error', reject)
      asked.on('response', async (res) => {
        let text = ''
        for await (const chunk of res) text += chunk
        const said = JSON.parse(text) as { code?: string }
        resolve(
          `${res.statusCode} ${said.code ?? text} ${res.headers['set-cookie'] ? 'cookie' : 'no cookie'}`,
        )
      })
      asked.end(sent)
    })
  return { call, ledger }
}

test('a store reaches a hosted copy at its own name, without a page and without a cookie', async (t) => {
  const changed: string[] = []
  const { call, ledger } = await hosted(t, changed)
  const renewed = { signedPayload: notice(apple, {}, today()) }
  assert.equal(await call('/v1/shop/apple', renewed), '200 {"noted":true} no cookie')
  assert.equal((await ledger.find('apple', '2000000000000001'))?.person, ANA)
  // Whoever remembered Ana's plan is told that it may have changed.
  assert.deepEqual(changed, [ANA])
  assert.equal(await call('/v1/shop/apple', renewed, { host: 'other.example' }), '403 origin no cookie')
  assert.equal(await call('/v1/shop/apple', renewed, { origin: `https://${HOST}` }), '403 origin no cookie')
  assert.equal(await call('/v1/shop/apple', renewed, { cookie: 'kucino=1' }), '403 origin no cookie')
  // The page's own address still wants a page: the origin, the word, and somebody signed in.
  const proof = { store: 'apple', proof: 'a'.repeat(200) }
  assert.equal(await call('/v1/shop/accept', proof), '403 origin no cookie')
  const page = { origin: `https://${HOST}`, 'x-kucino': 'recipe' }
  assert.equal(await call('/v1/shop/accept', proof, page), '401 changed_profile no cookie')
  // A sandbox notice for somebody who is no tester writes nothing and tells nobody.
  const trial = notice(
    apple,
    {},
    today({ environment: 'Sandbox', originalTransactionId: '2000000000000009' }),
  )
  assert.equal(await call('/v1/shop/apple', { signedPayload: trial }), '200 {"noted":true} no cookie')
  assert.equal(await ledger.find('apple', '2000000000000009'), null)
  assert.deepEqual(changed, [ANA])
})

test('a plan the server remembers is asked for anew once a purchase changed it', async (t) => {
  let plan = { plan: 'premium', source: 'apple', until: new Date(Date.now() + 86_400_000).toISOString() }
  let asked = 0
  const project = createServer((_, res) => {
    asked += 1
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify([{ ...plan, joined: '2026-12-01T10:00:00+00:00' }]))
  })
  project.listen(0, '127.0.0.1')
  await once(project, 'listening')
  t.after(() => project.close())
  const at = project.address()
  assert(at && typeof at === 'object')
  const required = { ...DEFAULTS, plans: { required: true, freeDays: 0 } }
  const standings = new Standings({ origin: `http://127.0.0.1:${at.port}`, key: 'k' }, () => required)
  const ana: Signed = {
    id: ANA,
    email: 'ana@example.test',
    access: 'token',
    session: null,
    expires: Date.now() + 60_000,
  }
  assert.equal(await standings.premium(ana), true)
  // Refunded. Within the minute the server would go on saying what it remembers.
  plan = { plan: 'free', source: 'apple', until: new Date(Date.now() - 1000).toISOString() }
  assert.equal(await standings.premium(ana), true)
  assert.equal(asked, 1)
  standings.forget(ANA)
  assert.equal(await standings.premium(ana), false)
  assert.equal(asked, 2)
  // Somebody the server never met is not made up by forgetting.
  standings.forget('22222222-2222-4222-8222-222222222222')
})
