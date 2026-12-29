import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { Brake } from '../../apps/api/account/brake.ts'
import { error, reply } from '../../apps/api/http.ts'
import { Minute } from '../../apps/api/minute.ts'
import { MemoryLedger } from '../../apps/api/shop/ledger.ts'
import { fromStore, openShop, shopRoutes, storeNotice } from '../../apps/api/shop/routes.ts'
import { Rows } from '../../apps/api/shop/rows.ts'
import { readShop } from '../../apps/api/shop/settings.ts'
import { Shop } from '../../apps/api/shop/shop.ts'
import { ANA, authority, BEN, NOW, notice, signedBy, transaction } from './shop-made.ts'

const refused = (code: string) => (error: unknown) => error instanceof Error && error.message === code
// Invented values in the shapes of real ones. None of them opens anything anywhere.
const env = {
  KUCINO_SUPABASE_URL: 'https://made-up-project.supabase.co',
  KUCINO_SUPABASE_KEY: 'sb_publishable_0123456789abcdefghij',
  KUCINO_SHOP_WRITER: 'made-up-writer-0123456789-0123456789-abcdef',
}

test('the shop is off unless its settings are there, and says nothing of what they were', () => {
  const warned: unknown[][] = []
  const warn = console.warn
  console.warn = (...said: unknown[]) => void warned.push(said)
  try {
    assert.equal(readShop({}), null)
    assert.equal(
      readShop({
        KUCINO_SUPABASE_URL: env.KUCINO_SUPABASE_URL,
        KUCINO_SUPABASE_KEY: env.KUCINO_SUPABASE_KEY,
      }),
      null,
    )
    assert.equal(readShop({ ...env, KUCINO_SHOP: 'off' }), null)
    assert.equal(openShop(null), null)
    assert.deepEqual(warned, [])
    assert.deepEqual(readShop(env), {
      origin: 'https://made-up-project.supabase.co',
      key: env.KUCINO_SUPABASE_KEY,
      writer: env.KUCINO_SHOP_WRITER,
      app: null,
      google: null,
    })
    assert.equal(readShop({ ...env, KUCINO_SHOP_APPLE_APP: '6700000001' })?.app, 6700000001)
    assert.ok(openShop(readShop(env)))
    for (const wrong of [
      { KUCINO_SUPABASE_URL: 'http://made-up-project.supabase.co' },
      { KUCINO_SUPABASE_URL: 'https://made-up-project.supabase.co/rest' },
      { KUCINO_SUPABASE_URL: undefined },
      // A secret key in the place of the public one is refused, not used.
      { KUCINO_SUPABASE_KEY: 'sb_secret_0123456789abcdefghij' },
      { KUCINO_SHOP_WRITER: 'short' },
      { KUCINO_SHOP_APPLE_APP: 'com.nasrinai.kucino' },
    ])
      assert.equal(readShop({ ...env, ...wrong }), null, JSON.stringify(wrong))
    assert.equal(
      readShop({ ...env, KUCINO_SHOP_GOOGLE_EMAIL: 'reader@made-up.iam.gserviceaccount.com' })?.google,
      null,
    )
    const said = JSON.stringify(warned)
    assert.equal(warned.length, 7)
    for (const value of [...Object.values(env), 'sb_secret', 'short', 'reader@'])
      assert.ok(!said.includes(value), value)
  } finally {
    console.warn = warn
  }
})

test('the live table is reached through its four functions, with the secret in a header', async () => {
  const calls: { url: string; init: RequestInit }[] = []
  let answer: () => Response = () => Response.json('kept')
  const rows = new Rows(readShop(env) ?? assert.fail(), async (url, init) => {
    calls.push({ url, init })
    return answer()
  })
  const row = {
    store: 'apple',
    original: '1',
    person: ANA,
    plan: 'yearly',
    until: NOW,
    revoked: false,
    sandbox: false,
    seen: NOW,
  } as const
  assert.equal(await rows.keep(row), 'kept')
  const [first] = calls
  assert.equal(first?.url, 'https://made-up-project.supabase.co/rest/v1/rpc/shop_keep')
  assert.deepEqual(first?.init.headers, {
    apikey: env.KUCINO_SUPABASE_KEY,
    'x-kucino-shop': env.KUCINO_SHOP_WRITER,
    'content-type': 'application/json',
    accept: 'application/json',
  })
  assert.deepEqual(JSON.parse(String(first?.init.body)), { purchase: { ...row, replaces: null } })
  assert.equal(first?.init.redirect, 'error')
  answer = () => Response.json(row)
  assert.deepEqual(await rows.find('apple', '1'), row)
  answer = () => Response.json(null)
  assert.equal(await rows.find('apple', '2'), null)
  answer = () => Response.json(true)
  assert.equal(await rows.tester(ANA), true)
  assert.equal(await rows.proven(), true)
  assert.deepEqual(
    calls.map(({ url }) => url.split('/').pop()),
    ['shop_keep', 'shop_find', 'shop_find', 'shop_tester', 'shop_proven'],
  )
  // An answer that cannot be read is never taken for a yes.
  for (const wrong of [
    () => Response.json('yes'),
    () => Response.json({ outcome: 'kept' }),
    () => new Response('no', { status: 401 }),
    () => new Response('<html>'),
  ]) {
    answer = wrong
    await assert.rejects(rows.keep(row), refused('shop_unavailable'))
    await assert.rejects(rows.tester(ANA), refused('shop_unavailable'))
  }
})

test('the three addresses: a signed-in person brings a proof, and the stores send notices', async () => {
  const apple = authority()
  let shop: Shop | null = new Shop(new MemoryLedger(), null, { roots: apple.roots, app: 6700000001 })
  let person: string | null = ANA
  const [minute, brake] = [new Minute(), new Brake()]
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    const answered =
      shop && fromStore(req.method, path)
        ? storeNotice(shop, req, path, 'a caller', NOW, minute)
        : shopRoutes(shop, req, path, person, NOW, brake)
    answered.then(
      (data) => reply(res, data),
      (failure) => error(res, failure),
    )
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  const post = async (path: string, body: unknown, type = 'application/json') => {
    const answer = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: { 'content-type': type },
      body: JSON.stringify(body),
    })
    return [answer.status, await answer.json()] as const
  }
  try {
    const proof = { store: 'apple', proof: signedBy(apple, transaction()) }
    const [status, accepted] = await post('/v1/shop/accept', proof)
    assert.equal(status, 200)
    assert.equal(accepted.plan, 'monthly')
    assert.deepEqual(await post('/v1/shop/apple', { signedPayload: notice(apple) }), [200, { noted: true }])
    const told = {
      message: {
        data: Buffer.from(
          JSON.stringify({ packageName: 'com.nasrinai.kucino', testNotification: {} }),
        ).toString('base64'),
      },
    }
    assert.deepEqual(await post('/v1/shop/google', told), [200, { noted: true }])
    assert.equal((await post('/v1/shop/apple', { signedPayload: notice(authority()) }))[0], 400)
    assert.equal((await post('/v1/shop/accept', { ...proof, person: BEN }))[0], 400)
    assert.equal((await post('/v1/shop/accept', proof, 'text/plain'))[0], 400)
    assert.equal((await post('/v1/shop/accept', { store: 'apple', proof: 'A'.repeat(30_000) }))[0], 413)
    assert.equal((await post('/v1/shop/other', {}))[0], 404)
    person = BEN
    assert.equal((await post('/v1/shop/accept', proof))[0], 403)
    person = null
    assert.equal((await post('/v1/shop/accept', proof))[0], 401)
    shop = null
    assert.equal((await post('/v1/shop/accept', proof))[0], 404)
    assert.equal((await post('/v1/shop/apple', { signedPayload: notice(apple) }))[0], 404)
  } finally {
    server.close()
  }
})
