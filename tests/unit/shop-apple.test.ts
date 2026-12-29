import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { test } from 'node:test'
import { readTransaction } from '../../apps/api/shop/apple.ts'
import { MemoryLedger } from '../../apps/api/shop/ledger.ts'
import { Shop } from '../../apps/api/shop/shop.ts'
import { APPLE_ROOTS } from '../../apps/api/shop/signed.ts'
import { PRODUCTS } from '../../packages/contracts/shop.ts'
import { ANA, authority, BEN, DAY, NOW, signedBy, transaction } from './shop-made.ts'

const apple = authority()
const check = { now: NOW, roots: apple.roots }
const refused = (code: string) => (error: unknown) => error instanceof Error && error.message === code
const proof = (more: Record<string, unknown> = {}) => signedBy(apple, transaction(more))
const bring = (shop: Shop, person: string, more: Record<string, unknown> = {}) =>
  shop.accept(person, { store: 'apple', proof: proof(more) }, NOW)

test('a signed transaction of ours becomes a plan for the person it names', async () => {
  const ledger = new MemoryLedger()
  const shop = new Shop(ledger, null, { roots: apple.roots })
  assert.equal(await shop.proven(), false)
  assert.deepEqual(await bring(shop, ANA), {
    plan: 'monthly',
    until: NOW + 29 * DAY,
    finish: '2000000000000077',
    test: false,
  })
  assert.equal(
    (await bring(shop, ANA, { productId: PRODUCTS.yearly, originalTransactionId: '9' })).plan,
    'yearly',
  )
  assert.equal(await shop.proven(), true)
  // Apple writes the person in capitals on some systems.
  assert.equal(readTransaction(proof({ appAccountToken: ANA.toUpperCase() }), check).person, ANA)
})

test('another app, another product, another kind and other surroundings are refused', () => {
  for (const wrong of [
    { bundleId: 'com.nasrinai.kucino.other' },
    { bundleId: 'com.example.app' },
    { productId: 'com.nasrinai.kucino.premium.weekly' },
    { type: 'Consumable' },
    { type: 'Non-Renewing Subscription' },
    { environment: 'Xcode' },
    { environment: 'LocalTesting' },
  ])
    assert.throws(
      () => readTransaction(proof(wrong), check),
      refused('shop_other_app'),
      JSON.stringify(wrong),
    )
})

test('a purchase opens Kucino only for the person it was bought for', async () => {
  const ledger = new MemoryLedger()
  const shop = new Shop(ledger, null, { roots: apple.roots })
  await assert.rejects(bring(shop, BEN), refused('shop_other_person'))
  await assert.rejects(bring(shop, ANA, { appAccountToken: undefined }), refused('shop_other_person'))
  await assert.rejects(bring(shop, ANA, { appAccountToken: 'ana' }), refused('shop_forged'))
  assert.equal(await ledger.find('apple', '2000000000000001'), null)
})

test('an expired or a taken-back purchase opens nothing', async () => {
  const shop = new Shop(new MemoryLedger(), null, { roots: apple.roots })
  await assert.rejects(bring(shop, ANA, { expiresDate: NOW }), refused('shop_expired'))
  await assert.rejects(bring(shop, ANA, { expiresDate: undefined }), refused('shop_other_person'))
  await assert.rejects(
    bring(shop, ANA, { revocationDate: NOW - 5000, revocationReason: 0 }),
    refused('shop_revoked'),
  )
})

test('a sandbox purchase opens the app for a tester and for nobody else', async () => {
  const ledger = new MemoryLedger([BEN])
  const shop = new Shop(ledger, null, { roots: apple.roots })
  await assert.rejects(bring(shop, ANA, { environment: 'Sandbox' }), refused('shop_sandbox'))
  assert.equal(await ledger.find('apple', '2000000000000001'), null)
  const accepted = await bring(shop, BEN, { environment: 'Sandbox', appAccountToken: BEN })
  assert.equal(accepted.test, true)
  // A tester's purchase is no proof that the live store works.
  assert.equal(await shop.proven(), false)
})

test('a chain that does not lead to the pinned root is refused', () => {
  const stranger = authority()
  const said = transaction()
  const wrong: Record<string, string> = {
    'another root': signedBy(stranger, said),
    'our certificates, their key': signedBy(apple, said, { key: stranger.key }),
    'their signer under our root': signedBy(stranger, said, {
      x5c: [stranger.x5c[0], apple.x5c[1], apple.x5c[2]],
    }),
    'their middle under our root': signedBy(stranger, said, {
      x5c: [stranger.x5c[0], stranger.x5c[1], apple.x5c[2]],
    }),
    'two certificates': signedBy(apple, said, { x5c: apple.x5c.slice(0, 2) }),
    'the root alone, three times': signedBy(apple, said, { x5c: [apple.x5c[2], apple.x5c[2], apple.x5c[2]] }),
    'not a certificate': signedBy(apple, said, { x5c: ['AAAA', apple.x5c[1], apple.x5c[2]] }),
    'signed tomorrow': proof({ signedDate: NOW + DAY }),
    'no time of signing': proof({ signedDate: undefined }),
  }
  for (const [what, text] of Object.entries(wrong))
    assert.throws(() => readTransaction(text, check), refused('shop_forged'), what)
  const unmarked = authority({ leafMark: false })
  assert.throws(
    () => readTransaction(signedBy(unmarked, said), { now: NOW, roots: unmarked.roots }),
    refused('shop_forged'),
  )
  const plain = authority({ middleMark: false })
  assert.throws(
    () => readTransaction(signedBy(plain, said), { now: NOW, roots: plain.roots }),
    refused('shop_forged'),
  )
  // A certificate that may itself sign certificates is no signer of transactions.
  const above = authority({ leafCa: true })
  assert.throws(
    () => readTransaction(signedBy(above, said), { now: NOW, roots: above.roots }),
    refused('shop_forged'),
  )
  // The real root is the default: a made-up authority is never good against it.
  assert.match(APPLE_ROOTS.join(), /^[0-9a-f]{64}$/)
  assert.throws(() => readTransaction(proof(), { now: NOW }), refused('shop_forged'))
})

test('the certificate has to be valid when the transaction was signed', () => {
  const old = authority({ leafFrom: NOW - 900 * DAY, leafTo: NOW - 100 * DAY })
  const at = { now: NOW, roots: old.roots }
  assert.throws(() => readTransaction(signedBy(old, transaction()), at), refused('shop_forged'))
  // Signed while it was valid: still true today, as a renewal from last year is.
  const then = transaction({ signedDate: NOW - 200 * DAY })
  assert.equal(readTransaction(signedBy(old, then), at).original, '2000000000000001')
  const early = authority({ leafFrom: NOW + DAY })
  assert.throws(
    () => readTransaction(signedBy(early, transaction()), { now: NOW, roots: early.roots }),
    refused('shop_forged'),
  )
})

test('only ES256 is taken: no "none", no shared secret, no RSA', () => {
  const said = transaction()
  assert.throws(() => readTransaction(signedBy(apple, said, { alg: 'none' }), check), refused('shop_forged'))
  // The classic trick: the public key, which everybody has, used as a shared secret.
  const known = apple.open.export({ type: 'spki', format: 'der' })
  assert.throws(
    () => readTransaction(signedBy(apple, said, { alg: 'HS256', secret: known }), check),
    refused('shop_forged'),
  )
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 })
  for (const alg of ['RS256', 'PS256', 'ES384', 'es256'])
    assert.throws(
      () => readTransaction(signedBy(apple, said, { alg, key: rsa.privateKey }), check),
      refused('shop_forged'),
      alg,
    )
})

test('a changed letter, a fourth part and a text that is too long are refused', () => {
  const good = proof()
  const [head = '', body = '', signature = ''] = good.split('.')
  const changed = Buffer.from(JSON.stringify(transaction({ expiresDate: NOW + 9000 * DAY }))).toString(
    'base64url',
  )
  for (const text of [
    `${head}.${changed}.${signature}`,
    `${good}.x`,
    `${head}.${body}`,
    `${head}.${body}.`,
    '',
    'a.b.c',
    `${good}${'A'.repeat(20_000)}`,
  ])
    assert.throws(() => readTransaction(text, check), refused('shop_forged'))
})

test('the same proof twice changes nothing', async () => {
  const ledger = new MemoryLedger()
  const shop = new Shop(ledger, null, { roots: apple.roots })
  const first = await bring(shop, ANA)
  const row = await ledger.find('apple', '2000000000000001')
  assert.deepEqual(await bring(shop, ANA), first)
  assert.deepEqual(await ledger.find('apple', '2000000000000001'), row)
  assert.equal(await ledger.keep({ ...(row ?? assert.fail()) }), 'same')
})

test('an account that is gone gets nothing written, and nobody is told that a plan changed', async () => {
  const maker = authority()
  const changed: string[] = []
  const tell = (person: string) => void changed.push(person)
  const gone = {
    keep: async () => 'nobody' as const,
    find: async () => null,
    tester: async () => false,
    proven: async () => false,
  }
  const shop = new Shop(gone, null, { roots: maker.roots, changed: tell })
  const proof = { store: 'apple' as const, proof: signedBy(maker, transaction()) }
  await assert.rejects(shop.accept(ANA, proof, NOW), { status: 403, code: 'shop_other_person' })
  assert.deepEqual(changed, [])
  // Kept: whoever remembers Ana's plan hears of it once.
  const kept = new Shop(new MemoryLedger(), null, {
    roots: maker.roots,
    changed: tell,
  })
  await kept.accept(ANA, proof, NOW)
  assert.deepEqual(changed, [ANA])
})
