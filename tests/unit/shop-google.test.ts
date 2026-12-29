import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Play, readPlay, readPush } from '../../apps/api/shop/google.ts'
import { MemoryLedger } from '../../apps/api/shop/ledger.ts'
import { Shop } from '../../apps/api/shop/shop.ts'
import { ANA, BEN, DAY, NOW } from './shop-made.ts'

const refused = (code: string) => (error: unknown) => error instanceof Error && error.message === code
const TOKEN = 'made-up-purchase-token.AO-J1Oz'
const NEXT = 'made-up-second-token.AO-J1Oz'
/** Google's answer about a token, with the names of its reference. Invented values throughout. */
const answer = (more: Record<string, unknown> = {}) => ({
  kind: 'androidpublisher#subscriptionPurchaseV2',
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
  externalAccountIdentifiers: { obfuscatedExternalAccountId: ANA },
  lineItems: [
    {
      productId: 'premium',
      expiryTime: new Date(NOW + 30 * DAY).toISOString(),
      offerDetails: { basePlanId: 'yearly' },
    },
  ],
  ...more,
})
/** Stands in for Google: it answers from a list and counts what it was asked. */
function play(answers: Record<string, unknown>) {
  const asked: string[] = []
  const acknowledged: string[] = []
  let broken = false
  const api: Play = {
    async subscription(token) {
      asked.push(token)
      return answers[token] ?? null
    },
    async acknowledge(token) {
      if (broken) throw new Error('shop_unavailable')
      acknowledged.push(token)
    },
  }
  const breakIt = (now: boolean) => {
    broken = now
  }
  return { api, asked, acknowledged, answers, breakIt }
}
const bring = (shop: Shop, person: string, proof = TOKEN, at = NOW) =>
  shop.accept(person, { store: 'google', proof, plan: 'monthly' }, at)

test("Google's own answer about the token becomes the plan, and Google is told once", async () => {
  const google = play({ [TOKEN]: answer() })
  const shop = new Shop(new MemoryLedger(), google.api)
  // The page said "monthly". Google says "yearly", and Google is believed.
  assert.deepEqual(await bring(shop, ANA), {
    plan: 'yearly',
    until: NOW + 30 * DAY,
    finish: null,
    test: false,
  })
  assert.deepEqual(google.acknowledged, [TOKEN])
  google.answers[TOKEN] = answer({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' })
  await bring(shop, ANA)
  assert.deepEqual(google.acknowledged, [TOKEN])
})

test('when telling Google fails, the next try tells it', async () => {
  const google = play({ [TOKEN]: answer() })
  const shop = new Shop(new MemoryLedger(), google.api)
  google.breakIt(true)
  await assert.rejects(bring(shop, ANA), refused('shop_unavailable'))
  google.breakIt(false)
  assert.equal((await bring(shop, ANA)).plan, 'yearly')
  assert.deepEqual(google.acknowledged, [TOKEN])
})

test('a token Google does not know, of another person or of another product is refused', async () => {
  const google = play({
    [TOKEN]: answer(),
    other: answer({ lineItems: [{ productId: 'gems', expiryTime: new Date(NOW + DAY).toISOString() }] }),
    nobody: answer({ externalAccountIdentifiers: {} }),
    weekly: answer({ lineItems: [{ productId: 'premium', offerDetails: { basePlanId: 'weekly' } }] }),
  })
  const shop = new Shop(new MemoryLedger(), google.api)
  await assert.rejects(bring(shop, ANA, 'never-given-out-by-google'), refused('shop_forged'))
  await assert.rejects(bring(shop, BEN), refused('shop_other_person'))
  await assert.rejects(bring(shop, ANA, 'other'.padEnd(24, '-')), refused('shop_forged'))
  for (const [token, code] of [
    ['other', 'shop_other_app'],
    ['weekly', 'shop_other_app'],
    ['nobody', 'shop_other_person'],
  ] as const)
    assert.throws(() => readPlay(google.answers[token], token, NOW), refused(code), token)
  assert.throws(() => readPlay({ lineItems: 'none' }, TOKEN, NOW), refused('shop_unavailable'))
  assert.deepEqual(google.acknowledged, [])
  // Without a service account no Android purchase is taken at all.
  await assert.rejects(bring(new Shop(new MemoryLedger(), null), ANA), refused('shop_unavailable'))
})

test('waiting, on hold, paused and expired purchases open nothing', async () => {
  const google = play({})
  const shop = new Shop(new MemoryLedger(), google.api)
  // Each asking is a moment later: at one and the same moment a word never undoes "taken back".
  let at = NOW
  const states: [string, string][] = [
    ['SUBSCRIPTION_STATE_PENDING', 'shop_waiting'],
    ['SUBSCRIPTION_STATE_ON_HOLD', 'shop_revoked'],
    ['SUBSCRIPTION_STATE_PAUSED', 'shop_revoked'],
    ['SUBSCRIPTION_STATE_EXPIRED', 'shop_revoked'],
    ['SUBSCRIPTION_STATE_SOMETHING_NEW', 'shop_revoked'],
  ]
  for (const [state, code] of states) {
    google.answers[TOKEN] = answer({ subscriptionState: state })
    await assert.rejects(bring(shop, ANA, TOKEN, ++at), refused(code), state)
  }
  const past = [
    {
      productId: 'premium',
      expiryTime: new Date(NOW - 1).toISOString(),
      offerDetails: { basePlanId: 'monthly' },
    },
  ]
  for (const state of ['SUBSCRIPTION_STATE_CANCELED', 'SUBSCRIPTION_STATE_EXPIRED']) {
    google.answers[TOKEN] = answer({ subscriptionState: state, lineItems: past })
    await assert.rejects(bring(shop, ANA, TOKEN, ++at), refused('shop_expired'), state)
  }
  assert.deepEqual(google.acknowledged, [])
  // Cancelled, and still paid for until the end of the month.
  google.answers[TOKEN] = answer({ subscriptionState: 'SUBSCRIPTION_STATE_CANCELED' })
  assert.equal((await bring(shop, ANA, TOKEN, ++at)).until, NOW + 30 * DAY)
})

test('a test purchase opens the app for a tester only', async () => {
  const google = play({ [TOKEN]: answer({ testPurchase: {} }) })
  await assert.rejects(bring(new Shop(new MemoryLedger(), google.api), ANA), refused('shop_sandbox'))
  assert.deepEqual(google.acknowledged, [])
  assert.equal((await bring(new Shop(new MemoryLedger([ANA]), google.api), ANA)).test, true)
})

test('one purchase never serves two people', async () => {
  const google = play({ [TOKEN]: answer() })
  const ledger = new MemoryLedger()
  const shop = new Shop(ledger, google.api)
  await bring(shop, ANA)
  // Whatever makes the same purchase name somebody else later, the first person keeps it.
  google.answers[TOKEN] = answer({ externalAccountIdentifiers: { obfuscatedExternalAccountId: BEN } })
  await assert.rejects(bring(shop, BEN), refused('shop_taken'))
  assert.equal((await ledger.find('google', TOKEN))?.person, ANA)
})

test('a new token that takes the place of an old one closes the old one', async () => {
  const google = play({ [TOKEN]: answer(), [NEXT]: answer({ linkedPurchaseToken: TOKEN }) })
  const ledger = new MemoryLedger()
  const shop = new Shop(ledger, google.api)
  await bring(shop, ANA)
  await shop.accept(ANA, { store: 'google', proof: NEXT, plan: 'yearly' }, NOW + 1000)
  assert.equal((await ledger.find('google', TOKEN))?.revoked, true)
  assert.equal((await ledger.find('google', NEXT))?.revoked, false)
})

const push = (inner: object) => ({
  message: { data: Buffer.from(JSON.stringify(inner)).toString('base64'), messageId: '1' },
  subscription: 'x',
})
const about = (token: string, more: object = {}) =>
  push({
    version: '1.0',
    packageName: 'com.nasrinai.kucino',
    eventTimeMillis: '1',
    subscriptionNotification: { notificationType: 13, purchaseToken: token },
    ...more,
  })

test('a notice from Google only makes the server ask again about a token it already has', async () => {
  const google = play({ [TOKEN]: answer() })
  const ledger = new MemoryLedger()
  const shop = new Shop(ledger, google.api)
  // A stranger posts a token nobody brought: Google is not asked.
  assert.equal(await shop.google(about(TOKEN), NOW), 'ignored')
  assert.deepEqual(google.asked, [])
  await bring(shop, ANA)
  google.answers[TOKEN] = answer({ subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED' })
  assert.equal(await shop.google(about(TOKEN), NOW + 5000), 'kept')
  assert.equal((await ledger.find('google', TOKEN))?.revoked, true)
  // The same notice again, and one that arrives late with an old time in it: Google's answer of now counts.
  assert.equal(await shop.google(about(TOKEN), NOW + 6000), 'same')
  delete google.answers[TOKEN]
  assert.equal(
    await shop.google(
      push({ packageName: 'com.nasrinai.kucino', voidedPurchaseNotification: { purchaseToken: TOKEN } }),
      NOW + 7000,
    ),
    'same',
  )
  assert.equal(
    await shop.google(
      push({ packageName: 'com.nasrinai.kucino', testNotification: { version: '1.0' } }),
      NOW,
    ),
    'ignored',
  )
  assert.equal(readPush(about(TOKEN)), TOKEN)
  assert.throws(() => readPush(about(TOKEN, { packageName: 'com.example.app' })), refused('shop_other_app'))
  for (const wrong of [
    {},
    { message: {} },
    { message: { data: 'e30' } },
    { message: { data: '!!' } },
    'text',
    null,
  ])
    assert.throws(() => readPush(wrong), refused('invalid_request'))
})
