/**
 * In-app purchases through the server, with everything real behind it that can be real here:
 * the stand-in signs people in, the purchases table and its functions run on a throwaway Postgres
 * (supabase/migrations), and "Apple" is a certificate authority made in the test. No store, no
 * project and no key of anybody's is touched.
 */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { app } from '../../apps/api/server.ts'
import { Rows } from '../../apps/api/shop/rows.ts'
import { Shop } from '../../apps/api/shop/shop.ts'
import { standIn } from '../integration/supabase.ts'
import { type Heard, projectOf, visitor } from '../integration/visitor.ts'
import { authority, notice, signedBy, transaction } from '../unit/shop-made.ts'
import { cluster } from './cluster.ts'
import { postgresRows } from './postgrest.ts'

const { psql, options } = cluster()
const DAY = 86_400_000
const apple = authority()
const code = (answer: Heard) => `${answer.status} ${(answer.json as { code?: string } | null)?.code ?? ''}`
type After = { after: (done: () => void) => void }
type Opened = { plans?: { known: { plan: { kind: string; source?: string; until?: number | null } } | null } }
const planOf = (opened: unknown) => (opened as Opened).plans?.known?.plan

/** The Data API in front of the four functions: one call, as a guest, with the header it came with. */
async function database(url: string, init: RequestInit): Promise<Response> {
  const name = /\/rest\/v1\/rpc\/(shop_[a-z]+)$/.exec(url)?.[1]
  const headers = init.headers as Record<string, string>
  const sent = Object.entries(JSON.parse(String(init.body)) as Record<string, unknown>).map(
    ([key, value]) =>
      `${key} => '${(typeof value === 'object' ? JSON.stringify(value) : String(value)).replaceAll("'", "''")}'`,
  )
  const sql = `\\set VERBOSITY verbose
begin;
select set_config('request.headers', '${JSON.stringify({ 'x-kucino-shop': headers['x-kucino-shop'] })}', true) \\gset ignored_
set local role anon;
select to_json(public.${name}(${sent.join(', ')}));
commit;`
  try {
    return new Response(psql(sql).trim() || 'null', { headers: { 'content-type': 'application/json' } })
  } catch (error) {
    const status = /ERROR:\s+PT(\d{3})/.exec(String(error))?.[1]
    return Response.json({}, { status: Number(status ?? 400) })
  }
}

async function world(t: After, secret?: string) {
  const supabase = await standIn({
    rows: postgresRows(psql),
    born: (id, email) => psql(`insert into auth.users (id, email) values ('${id}', '${email}')`),
    signed: (session, user) =>
      psql(`insert into auth.sessions (id, user_id) values ('${session}', '${user}')`),
    left: (session) => psql(`delete from auth.sessions where id = '${session}'`),
  })
  const writer = secret ?? psql('set role owner_like; select private.shop_new_writer()').trim()
  const shopOf = (changed: (person: string) => void) =>
    new Shop(new Rows({ origin: 'https://db.invalid', key: 'unused', writer }, database), null, {
      roots: apple.roots,
      changed,
    })
  const server = app({ db: ':memory:', accounts: projectOf(supabase), pace: 80, shopOf })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
    supabase.close()
    psql(`delete from auth.users; update private.shop_door set proven_at = null, writer_hash = null`)
  })
  const at = server.address()
  assert(at && typeof at === 'object')
  return { supabase, url: `http://127.0.0.1:${at.port}` }
}
const plain = async (url: string, path: string, body: string, headers: Record<string, string> = {}) => {
  const answer = await fetch(url + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  })
  return `${answer.status} ${((await answer.json()) as { code?: string; noted?: boolean }).code ?? 'noted'}`
}
const inner = {
  version: '1.0',
  packageName: 'com.nasrinai.kucino',
  eventTimeMillis: '1',
  subscriptionNotification: { notificationType: 13, purchaseToken: 'b'.repeat(40) },
}
const PUSH = JSON.stringify({
  message: { data: Buffer.from(JSON.stringify(inner)).toString('base64'), messageId: '1' },
  subscription: 'x',
})
/** A transaction of today, for this person. */
const bought = (person: string, more: Record<string, unknown> = {}) =>
  transaction({
    appAccountToken: person,
    purchaseDate: Date.now() - 60_000,
    signedDate: Date.now() - 1000,
    expiresDate: Date.now() + 30 * DAY,
    ...more,
  })

test('without its settings the shop is not there, for a page or for a store', async (t) => {
  const server = app({ db: ':memory:', accounts: null, shop: null })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const at = server.address()
  assert(at && typeof at === 'object')
  const url = `http://127.0.0.1:${at.port}`
  const guest = visitor(url)
  await guest.open()
  const proof = { store: 'apple', proof: signedBy(apple, bought('11111111-1111-4111-8111-111111111111')) }
  assert.equal(code(await guest.ask('/v1/shop/accept', 'POST', proof)), '404 shop_unavailable')
  assert.equal(await plain(url, '/v1/shop/apple', '{}'), '404 shop_unavailable')
  assert.equal(await plain(url, '/v1/shop/google', '{}'), '404 shop_unavailable')
  assert.equal(code(await guest.ask('/v1/shop/anything')), '404 shop_unavailable')
})

test('a purchase is written for who is signed in, and for nobody the page names', options, async (t) => {
  const { supabase, url } = await world(t)
  const ana = visitor(url, '127.0.8.1')
  const guest = visitor(url, '127.0.8.2')
  await guest.open()
  const her = (await ana.signIn(supabase, 'ana@example.test')) as { account: string }
  const proof = { store: 'apple', proof: signedBy(apple, bought(her.account)) }
  // A guest, a page that lost track of who it is, and a page of another site.
  assert.equal(code(await guest.ask('/v1/shop/accept', 'POST', proof)), '401 sign_in')
  assert.equal(
    code(await ana.ask('/v1/shop/accept', 'POST', proof, { 'x-kucino-profile': guest.profile })),
    '401 changed_profile',
  )
  assert.equal(
    code(await ana.ask('/v1/shop/accept', 'POST', proof, { origin: 'https://example.org' })),
    '403 origin',
  )
  assert.equal(planOf(await ana.open())?.kind, 'free')
  const accepted = await ana.ask('/v1/shop/accept', 'POST', proof)
  assert.equal(accepted.status, 200, accepted.text)
  assert.deepEqual(Object.keys(accepted.json as object).sort(), ['finish', 'plan', 'test', 'until'])
  assert.deepEqual(
    [(accepted.json as { plan: string }).plan, (accepted.json as { test: boolean }).test],
    ['monthly', false],
  )
  // At once: the very next question about the plan says so.
  const plan = planOf(await ana.open())
  assert.deepEqual([plan?.kind, plan?.source], ['premium', 'apple'])
  assert.equal(psql('select count(*) from private.purchases').trim(), '1')
  assert.equal(psql('select proven_at is not null from private.shop_door').trim(), 't')

  // Ben brings Ana's proof, and then a proof of his own for her purchase.
  const ben = visitor(url, '127.0.8.3')
  const his = (await ben.signIn(supabase, 'ben@example.test')) as { account: string }
  assert.equal(code(await ben.ask('/v1/shop/accept', 'POST', proof)), '403 shop_other_person')
  const stolen = { store: 'apple', proof: signedBy(apple, bought(his.account, { signedDate: Date.now() })) }
  assert.equal(code(await ben.ask('/v1/shop/accept', 'POST', stolen)), '409 shop_taken')
  assert.equal(planOf(await ben.open())?.kind, 'free')
  // Signed by somebody who is not Apple.
  const forged = { store: 'apple', proof: signedBy(authority(), bought(his.account)) }
  assert.equal(code(await ben.ask('/v1/shop/accept', 'POST', forged)), '400 shop_forged')
  // No Google client is set here: an Android purchase is not taken on trust.
  const android = { store: 'google', proof: 'a'.repeat(40) }
  assert.equal(code(await ben.ask('/v1/shop/accept', 'POST', android)), '404 shop_unavailable')
  assert.equal(psql('select count(*) from private.purchases').trim(), '1')

  // Apple says: refunded. Nobody is signed in on that call. The plan is gone with the answer.
  const refund = notice(
    apple,
    { notificationType: 'REFUND', signedDate: Date.now() },
    { ...bought(her.account, { signedDate: Date.now() }), revocationDate: Date.now() - 5000 },
  )
  assert.equal(await plain(url, '/v1/shop/apple', JSON.stringify({ signedPayload: refund })), '200 noted')
  assert.equal(planOf(await ana.open())?.kind, 'free')
  assert.equal(code(await ana.ask('/v1/shop/accept', 'POST', proof)), '410 shop_revoked')
  // The older "renewed" arrives after the refund: it changes nothing.
  const late = notice(apple, {}, bought(her.account, { signedDate: Date.now() - 60_000 }))
  assert.equal(await plain(url, '/v1/shop/apple', JSON.stringify({ signedPayload: late })), '200 noted')
  assert.equal(planOf(await ana.open())?.kind, 'free')

  // She deletes her account: the purchase row goes with it.
  assert.equal((await ana.ask('/v1/account', 'DELETE', { sure: true })).status, 200)
  assert.equal(psql('select count(*) from private.purchases').trim(), '0')
})

test('the two addresses for the stores take no page, no cookie, and only so much', options, async (t) => {
  const { url } = await world(t)
  const good = JSON.stringify({
    signedPayload: notice(apple, {}, bought('11111111-1111-4111-8111-111111111111')),
  })
  // A real notification for an account that is not there: noted, nothing written.
  assert.equal(await plain(url, '/v1/shop/apple', good), '200 noted')
  assert.equal(psql('select count(*) from private.purchases').trim(), '0')
  const added: Record<string, string>[] = [
    { origin: url },
    { cookie: 'kucino=abc' },
    { 'x-kucino': 'recipe' },
    { 'x-kucino-profile': 'me' },
    { 'sec-fetch-site': 'same-origin' },
    { referer: `${url}/` },
  ]
  for (const browser of added)
    assert.equal(await plain(url, '/v1/shop/apple', good, browser), '403 origin', JSON.stringify(browser))
  assert.equal(await plain(url, '/v1/shop/apple', good, { 'content-type': 'text/plain' }), '400 content_type')
  assert.equal(await plain(url, '/v1/shop/apple', '{"signedPayload":"x"}'), '400 invalid_request')
  assert.equal(
    await plain(url, '/v1/shop/apple', JSON.stringify({ signedPayload: 'a'.repeat(70_000) })),
    '413 too_large',
  )
  assert.equal(await plain(url, '/v1/shop/google', 'a'.repeat(30_000)), '413 too_large')
  // A push about a token nobody brought: noted, and nothing is asked of anybody.
  assert.equal(await plain(url, '/v1/shop/google', PUSH), '200 noted')
  assert.equal(
    await plain(url, '/v1/shop/google', '{"message":{"data":"bm90IGpzb24"}}'),
    '400 invalid_request',
  )
  // Not Apple's signature: refused, and the answer says nothing more.
  const forged = JSON.stringify({
    signedPayload: notice(authority(), {}, bought('11111111-1111-4111-8111-111111111111')),
  })
  assert.equal(await plain(url, '/v1/shop/apple', forged), '400 shop_forged')
  assert.equal((await fetch(`${url}/v1/shop/apple`)).status, 401)
  // A count of its own, by caller and only of what came to nothing: the stores cannot use up the
  // app's, nor the app theirs, and what Apple signed is kept whatever came before it
  // (tests/integration/floods.test.ts has the flood from one place and the store from another).
  const flood = await Promise.all(Array.from({ length: 620 }, () => plain(url, '/v1/shop/google', PUSH)))
  assert.ok(flood.filter((one) => one === '429 rate_limit').length > 500)
  assert.equal(await plain(url, '/v1/shop/apple', good), '200 noted')
  assert.equal((await visitor(url).ask('/v1/demo', 'POST', {})).status, 200)
})

test('with a wrong secret the database refuses, and the page is told to come back', options, async (t) => {
  const { supabase, url } = await world(t, 'f'.repeat(64))
  const ana = visitor(url, '127.0.8.4')
  const her = (await ana.signIn(supabase, 'ana@example.test')) as { account: string }
  const proof = { store: 'apple', proof: signedBy(apple, bought(her.account)) }
  assert.equal(code(await ana.ask('/v1/shop/accept', 'POST', proof)), '503 shop_unavailable')
  assert.equal(psql('select count(*) from private.purchases').trim(), '0')
  assert.equal(planOf(await ana.open())?.kind, 'free')
})
