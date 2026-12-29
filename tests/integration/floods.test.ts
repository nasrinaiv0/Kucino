/**
 * Floods from one place, as an attacker sent them: none may stop the app for everybody else, or
 * keep a store's own word out. Each case failed before the counts were made per caller.
 */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { request } from 'node:http'
import { test } from 'node:test'
import { readBlocks } from '../../apps/api/account/caller.ts'
import { app } from '../../apps/api/server.ts'
import { MemoryLedger } from '../../apps/api/shop/ledger.ts'
import { Shop } from '../../apps/api/shop/shop.ts'
import { ANA, authority, notice, signedBy, transaction } from '../unit/shop-made.ts'
import { standIn } from './supabase.ts'
import { type Heard, kucino, projectOf, visitor } from './visitor.ts'

type After = { after: (done: () => void) => void }
const HOST = 'kucino.example'
const NOON = Date.UTC(2026, 11, 29, 12)
const code = (answer: Heard) => `${answer.status} ${(answer.json as { code?: string } | null)?.code ?? ''}`
const tally = (all: readonly string[]) =>
  Object.fromEntries([...new Set(all)].sort().map((one) => [one, all.filter((said) => said === one).length]))

/** A hosted copy with a shop of the test's own: "Apple" is an authority made here, and the table is in memory. */
async function hosted(t: After, proxies?: string) {
  const apple = authority()
  const ledger = new MemoryLedger()
  const blocks = proxies ? readBlocks(proxies) : undefined
  const server = app({
    ...{ db: ':memory:', hosts: [HOST], proxies: blocks },
    shopOf: () => new Shop(ledger, null, { roots: apple.roots }),
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const at = server.address()
  assert.ok(at && typeof at === 'object')
  /** As a store's server calls: no page, no cookie. `from` is the address the host says it heard. */
  const post = (path: string, sent: string, from: string, more: Record<string, string> = {}) =>
    new Promise<string>((resolve, reject) => {
      const headers = {
        ...{ host: HOST, 'content-type': 'application/json', 'content-length': Buffer.byteLength(sent) },
        ...{ 'x-forwarded-for': from, ...more },
      }
      const asked = request({ host: '127.0.0.1', port: at.port, path, method: 'POST', headers })
      asked.on('error', reject)
      asked.on('response', async (res) => {
        let text = ''
        for await (const chunk of res) text += chunk
        const said = /"code":"([a-z_]+)"/.exec(text)?.[1] ?? ''
        resolve(`${res.statusCode} ${said}`)
      })
      asked.end(sent)
    })
  return { apple, ledger, post }
}
const together = async (count: number, lanes: number, one: (n: number) => Promise<string>) => {
  const said: string[] = []
  let next = 0
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      while (next < count) said.push(await one(next++))
    }),
  )
  return said
}

test('junk at the stores’ addresses keeps no notice of a store out', async (t) => {
  const { apple, ledger, post } = await hosted(t)
  const STORE = '17.58.0.10'
  const JUNK = '203.0.113.9'
  const bought = transaction({ signedDate: Date.now() - 5000, expiresDate: Date.now() + 300 * 86_400_000 })
  const told = (payload: Record<string, unknown>) =>
    JSON.stringify({ signedPayload: notice(apple, {}, payload) })
  assert.equal(await post('/v1/shop/apple', told(bought), STORE), '200 ')
  assert.equal((await ledger.find('apple', '2000000000000001'))?.revoked, false)
  // 700 posts of junk in a few seconds, at both addresses: more than was ever let in for everybody together.
  const junk = await together(700, 100, (n) =>
    post(n % 2 ? '/v1/shop/google' : '/v1/shop/apple', n % 4 < 2 ? 'x' : '{"signedPayload":"junk"}', JUNK),
  )
  assert.equal(junk.filter((said) => said.startsWith('200')).length, 0)
  // At Google's address that caller is refused before anything is looked up, after thirty.
  assert.ok(junk.filter((said) => said === '429 rate_limit').length > 300, JSON.stringify(tally(junk)))
  // The refund that the store sends meanwhile is kept: from its own address,
  const refund = { ...bought, signedDate: Date.now() - 1000, revocationDate: Date.now() - 2000 }
  assert.equal(await post('/v1/shop/apple', told(refund), STORE), '200 ')
  assert.equal((await ledger.find('apple', '2000000000000001'))?.revoked, true)
  // and from the very address the junk came from, as behind a proxy that both come through.
  const back = { ...bought, signedDate: Date.now() - 500 }
  assert.equal(await post('/v1/shop/apple', told(back), JUNK), '200 ')
  const row = await ledger.find('apple', '2000000000000001')
  assert.deepEqual([row?.revoked, row?.person], [false, ANA])
  // A forged notice is still nothing, however many came before it.
  const forged = JSON.stringify({ signedPayload: notice(authority(), {}, refund) })
  assert.equal(await post('/v1/shop/apple', forged, STORE), '400 shop_forged')
  assert.equal((await ledger.find('apple', '2000000000000001'))?.revoked, false)
  // Another caller at Google's address is not held for what the first one sent,
  assert.equal(await post('/v1/shop/google', 'x', '198.51.100.77'), '400 invalid_request')
  // and one notice far too large is turned away by its length alone.
  assert.equal(await post('/v1/shop/apple', 'x'.repeat(70_000), STORE), '413 too_large')
})

test('forged notices at Apple’s address are counted, and the true one still gets through', async (t) => {
  const { apple, ledger, post } = await hosted(t)
  const [SHARED, OTHER] = ['203.0.113.9', '198.51.100.8']
  const bought = transaction({ signedDate: Date.now() - 5000, expiresDate: Date.now() + 300 * 86_400_000 })
  const told = (by: typeof apple, payload: Record<string, unknown>) =>
    JSON.stringify({ signedPayload: notice(by, {}, payload) })
  const forged = told(authority(), bought)
  const first = await together(120, 20, () => post('/v1/shop/apple', forged, SHARED))
  assert.deepEqual(tally(first), { '400 shop_forged': 120 })
  // From here on a forged one is told to slow down, and only after a second.
  const began = performance.now()
  const more = await together(20, 10, () => post('/v1/shop/apple', forged, SHARED))
  assert.deepEqual(tally(more), { '429 rate_limit': 20 })
  assert.ok(performance.now() - began >= 1900, 'two rounds of ten did not wait')
  // What Apple signed is kept from that very address, while forged ones are still being held.
  const held = Promise.all(Array.from({ length: 10 }, () => post('/v1/shop/apple', forged, SHARED)))
  const refund = { ...bought, revocationDate: Date.now() - 2000 }
  assert.equal(await Promise.race([post('/v1/shop/apple', told(apple, refund), SHARED), held]), '200 ')
  assert.equal((await ledger.find('apple', '2000000000000001'))?.revoked, true)
  await held
  // Another address is not held for it, and neither is Google's word from the shared one.
  assert.equal(await post('/v1/shop/apple', forged, OTHER), '400 shop_forged')
  assert.equal(await post('/v1/shop/google', 'x', SHARED), '400 invalid_request')
})

test('ten addresses at once, each up to its own count, stop nobody else', async (t) => {
  // The minute stands still, however long a busy machine takes over the calls.
  const url = await kucino(t, null, () => NOON)
  const places = Array.from({ length: 10 }, (_, n) => visitor(url, `127.0.5.${n + 1}`))
  const said = await together(12_100, 40, async (n) => {
    const place = places[n % places.length]
    assert.ok(place)
    return code(await place.ask('/v1/nothing'))
  })
  assert.deepEqual(tally(said.map((one) => (one === '429 rate_limit' ? one : 'answered'))), {
    answered: 12_000,
    '429 rate_limit': 100,
  })
  const other = visitor(url, '127.0.7.8')
  assert.equal((await other.ask('/v1/demo', 'POST', {})).status, 200)
  assert.equal((await other.ask('/v1/recipes')).status, 200)
})

test('one address that calls without end is stopped alone, and everybody else goes on', async (t) => {
  const url = await kucino(t, null, () => NOON)
  const flood = visitor(url, '127.0.6.6')
  const said = await together(3700, 40, async () => code(await flood.ask('/v1/nothing')))
  assert.deepEqual(tally(said.map((one) => (one === '429 rate_limit' ? one : 'answered'))), {
    answered: 1200,
    '429 rate_limit': 2500,
  })
  const other = visitor(url, '127.0.7.7')
  assert.equal((await other.ask('/v1/demo', 'POST', {})).status, 200)
  assert.equal((await other.ask('/v1/recipes')).status, 200)
  // The pages and pictures of the flooding address are counted apart, and are still there.
  const page = await new Promise<number>((resolve, reject) => {
    const asked = request(`${url}/`, { localAddress: '127.0.6.6' }, (res) => {
      res.resume()
      resolve(res.statusCode ?? 0)
    })
    asked.on('error', reject)
    asked.end()
  })
  assert.notEqual(page, 429)
  assert.equal(code(await flood.ask('/v1/recipes')), '429 rate_limit')
})

test('behind a proxy the caller it names is counted, and only when the proxy itself was heard', async (t) => {
  const { post } = await hosted(t, '198.51.100.0/24')
  const junk = (from: string, named: string) =>
    post('/v1/shop/google', 'x', from, { 'cf-connecting-ip': named })
  for (let n = 0; n < 30; n++) assert.equal(await junk('198.51.100.5', '192.0.2.1'), '400 invalid_request')
  assert.equal(await junk('198.51.100.5', '192.0.2.1'), '429 rate_limit')
  // Somebody else through the same proxy address is another caller.
  assert.equal(await junk('198.51.100.5', '192.0.2.2'), '400 invalid_request')
  // Whoever reaches the host directly and writes the proxy's header is counted by their own address.
  for (let n = 0; n < 30; n++)
    assert.equal(await junk('203.0.113.50', `192.0.2.${n + 10}`), '400 invalid_request')
  assert.equal(await junk('203.0.113.50', '192.0.2.99'), '429 rate_limit')
})

test('one person brings ten proofs of purchase in ten minutes, and no more', async (t) => {
  const apple = authority()
  const supabase = await standIn()
  t.after(supabase.close)
  const ledger = new MemoryLedger()
  const server = app({
    ...{ db: ':memory:', accounts: projectOf(supabase), pace: 60 },
    shopOf: () => new Shop(ledger, null, { roots: apple.roots }),
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const at = server.address()
  assert.ok(at && typeof at === 'object')
  const url = `http://127.0.0.1:${at.port}`
  const ana = visitor(url, '127.0.8.1')
  await ana.signIn(supabase, 'ana@example.test')
  const forged = { store: 'apple', proof: signedBy(authority(), transaction()) }
  const said: string[] = []
  for (let n = 0; n < 12; n++) said.push(code(await ana.ask('/v1/shop/accept', 'POST', forged)))
  assert.deepEqual(tally(said), { '400 shop_forged': 10, '429 too_soon': 2 })
  // Another person, from the same place, is not held for it.
  const ben = visitor(url, '127.0.8.1')
  await ben.signIn(supabase, 'ben@example.test')
  assert.equal(code(await ben.ask('/v1/shop/accept', 'POST', forged)), '400 shop_forged')
})
