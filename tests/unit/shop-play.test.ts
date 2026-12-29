import assert from 'node:assert/strict'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { test } from 'node:test'
import { PlayApi, readAccount } from '../../apps/api/shop/play.ts'
import { NOW } from './shop-made.ts'

const refused = (code: string) => (error: unknown) => error instanceof Error && error.message === code
const TOKEN = 'made-up-purchase-token.AO-J1Oz'
const answer = () => ({ subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', lineItems: [] })

test('the Play client signs as the service account and says nothing of what went wrong', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  const account = readAccount('reader@made-up.iam.gserviceaccount.com', pem.replaceAll('\n', '\\n'))
  assert.ok(account)
  assert.equal(readAccount('reader@made-up.iam.gserviceaccount.com', 'not a key'), null)
  assert.equal(readAccount('no address', pem), null)
  assert.equal(readAccount(undefined, pem), null)
  const small = generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey.export({
    type: 'pkcs8',
    format: 'pem',
  })
  assert.equal(readAccount('reader@made-up.iam.gserviceaccount.com', small.toString()), null)
  const calls: { url: string; init: RequestInit }[] = []
  let status = 200
  const api = new PlayApi(
    account,
    async (url, init) => {
      calls.push({ url, init })
      if (url === 'https://oauth2.googleapis.com/token')
        return Response.json({ access_token: 'made-up-pass', expires_in: 3600 })
      return Response.json(answer(), { status })
    },
    () => NOW,
  )
  assert.deepEqual(await api.subscription(TOKEN), answer())
  await api.acknowledge(TOKEN)
  assert.deepEqual(
    calls.map(({ url }) => url),
    [
      'https://oauth2.googleapis.com/token',
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.nasrinai.kucino/purchases/subscriptionsv2/tokens/${TOKEN}`,
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.nasrinai.kucino/purchases/subscriptions/premium/tokens/${TOKEN}:acknowledge`,
    ],
  )
  assert.ok(calls.every(({ init }) => init.redirect === 'error' && init.signal))
  const assertion = new URLSearchParams(String(calls[0]?.init.body)).get('assertion') ?? ''
  const [head = '', claims = '', signature = ''] = assertion.split('.')
  assert.ok(createVerify('sha256').update(`${head}.${claims}`).verify(publicKey, signature, 'base64url'))
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url').toString()), {
    iss: 'reader@made-up.iam.gserviceaccount.com',
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: NOW / 1000,
    exp: NOW / 1000 + 600,
  })
  for (const [code, found] of [
    [404, null],
    [410, null],
    [400, null],
  ] as const) {
    status = code
    assert.equal(await api.subscription(TOKEN), found)
  }
  status = 500
  await assert.rejects(api.subscription(TOKEN), refused('shop_unavailable'))
  await assert.rejects(api.acknowledge(TOKEN), refused('shop_unavailable'))
  // A token that could change the address is never sent anywhere.
  const before = calls.length
  assert.equal(await api.subscription('../../../other/app?x='.padEnd(30, 'a')), null)
  assert.equal(calls.length, before)
})
