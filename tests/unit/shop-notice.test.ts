import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readNotice } from '../../apps/api/shop/apple.ts'
import { MemoryLedger } from '../../apps/api/shop/ledger.ts'
import { Shop } from '../../apps/api/shop/shop.ts'
import { ANA, authority, BEN, DAY, NOW, notice, signedBy, transaction } from './shop-made.ts'

const apple = authority()
const check = { now: NOW, roots: apple.roots, app: 6700000001 }
const refused = (code: string) => (error: unknown) => error instanceof Error && error.message === code
const ORIGINAL = '2000000000000001'
const open = (testers: string[] = []) => {
  const ledger = new MemoryLedger(testers)
  return { ledger, shop: new Shop(ledger, null, { roots: apple.roots, app: 6700000001 }) }
}

test('a renewal from Apple lengthens the plan of the person the purchase names', async () => {
  const { ledger, shop } = open()
  await shop.accept(ANA, { store: 'apple', proof: signedBy(apple, transaction()) }, NOW)
  const later = { signedDate: NOW + 30 * DAY, expiresDate: NOW + 59 * DAY, transactionId: '2000000000000099' }
  assert.equal(await shop.apple(notice(apple, {}, later), NOW + 30 * DAY), 'kept')
  assert.equal((await ledger.find('apple', ORIGINAL))?.until, NOW + 59 * DAY)
  // Apple sends a notice again until it hears "noted". The second time nothing changes.
  assert.equal(await shop.apple(notice(apple, {}, later), NOW + 30 * DAY), 'same')
})

test('notices in the wrong order end as the newest one says', async () => {
  const { ledger, shop } = open()
  await shop.accept(ANA, { store: 'apple', proof: signedBy(apple, transaction()) }, NOW)
  const refund = notice(
    apple,
    { notificationType: 'REFUND' },
    { signedDate: NOW + 2000, revocationDate: NOW + 1000 },
  )
  const renewal = notice(apple, {}, { signedDate: NOW + 500, expiresDate: NOW + 60 * DAY })
  assert.equal(await shop.apple(refund, NOW + 3000), 'kept')
  assert.equal(await shop.apple(renewal, NOW + 3000), 'stale')
  assert.equal((await ledger.find('apple', ORIGINAL))?.revoked, true)
  // The old proof from the phone no longer opens anything either.
  const old = shop.accept(ANA, { store: 'apple', proof: signedBy(apple, transaction()) }, NOW + 4000)
  await assert.rejects(old, refused('shop_revoked'))
  // Apple takes the refund back: the newest word again.
  const back = notice(apple, { notificationType: 'REFUND_REVERSED' }, { signedDate: NOW + 9000 })
  assert.equal(await shop.apple(back, NOW + 9500), 'kept')
  assert.equal((await ledger.find('apple', ORIGINAL))?.revoked, false)
})

test('a notice can come before the phone has brought the purchase', async () => {
  const { ledger, shop } = open()
  assert.equal(await shop.apple(notice(apple, { notificationType: 'SUBSCRIBED' }), NOW), 'kept')
  assert.equal((await ledger.find('apple', ORIGINAL))?.person, ANA)
  assert.equal(
    (await shop.accept(ANA, { store: 'apple', proof: signedBy(apple, transaction()) }, NOW)).plan,
    'monthly',
  )
})

test('a true envelope around a forged or foreign transaction is refused whole', () => {
  const stranger = authority()
  const inner = (text: string, more: object = {}) =>
    signedBy(apple, {
      notificationType: 'DID_RENEW',
      notificationUUID: '33333333-3333-4333-8333-333333333333',
      version: '2.0',
      signedDate: NOW - 1000,
      data: {
        bundleId: 'com.nasrinai.kucino',
        appAppleId: 6700000001,
        environment: 'Production',
        signedTransactionInfo: text,
        ...more,
      },
    })
  assert.throws(() => readNotice(inner(signedBy(stranger, transaction())), check), refused('shop_forged'))
  assert.throws(() => readNotice(notice(stranger), check), refused('shop_forged'))
  assert.throws(
    () => readNotice(inner(signedBy(apple, transaction()), { bundleId: 'com.example.app' }), check),
    refused('shop_other_app'),
  )
  assert.throws(
    () => readNotice(inner(signedBy(apple, transaction()), { appAppleId: 6700000002 }), check),
    refused('shop_other_app'),
  )
  assert.throws(
    () => readNotice(inner(signedBy(apple, transaction()), { appAppleId: undefined }), check),
    refused('shop_other_app'),
  )
  // A sandbox transaction dressed as a live notice.
  assert.throws(
    () => readNotice(inner(signedBy(apple, transaction({ environment: 'Sandbox' }))), check),
    refused('shop_forged'),
  )
  const theirs = signedBy(apple, {
    originalTransactionId: '5',
    signedDate: NOW - 1000,
    gracePeriodExpiresDate: NOW + 900 * DAY,
  })
  assert.throws(
    () => readNotice(inner(signedBy(apple, transaction()), { signedRenewalInfo: theirs }), check),
    refused('shop_forged'),
  )
  assert.throws(() => readNotice(notice(apple, { version: '1.0' }), check), refused('shop_forged'))
})

test('while Apple still tries to take the money, the plan holds for the days Apple names', () => {
  const info = transaction({ expiresDate: NOW - DAY })
  const text = signedBy(apple, {
    notificationType: 'DID_FAIL_TO_RENEW',
    subtype: 'GRACE_PERIOD',
    notificationUUID: '44444444-4444-4444-8444-444444444444',
    version: '2.0',
    signedDate: NOW - 500,
    data: {
      bundleId: 'com.nasrinai.kucino',
      appAppleId: 6700000001,
      environment: 'Production',
      signedTransactionInfo: signedBy(apple, info),
      signedRenewalInfo: signedBy(apple, {
        originalTransactionId: ORIGINAL,
        signedDate: NOW - 500,
        gracePeriodExpiresDate: NOW + 15 * DAY,
      }),
    },
  })
  const read = readNotice(text, check)
  assert.equal(read.purchase?.until, NOW + 15 * DAY)
  assert.equal(read.kind, 'DID_FAIL_TO_RENEW')
})

test('what is not about one subscription of ours is noted and changes nothing', async () => {
  const { ledger, shop } = open()
  const plain = {
    notificationType: 'TEST',
    notificationUUID: '55555555-5555-4555-8555-555555555555',
    version: '2.0',
    signedDate: NOW,
  }
  assert.equal(await shop.apple(signedBy(apple, plain), NOW), 'ignored')
  assert.equal(
    await shop.apple(signedBy(apple, { ...plain, notificationType: 'RENEWAL_EXTENSION', summary: {} }), NOW),
    'ignored',
  )
  // A sandbox notice about somebody who is no tester.
  const sandbox = notice(apple, { data: undefined }, {})
  assert.equal(await shop.apple(sandbox, NOW), 'ignored')
  const test = (person: string) =>
    signedBy(apple, {
      ...plain,
      notificationType: 'SUBSCRIBED',
      data: {
        bundleId: 'com.nasrinai.kucino',
        environment: 'Sandbox',
        signedTransactionInfo: signedBy(
          apple,
          transaction({ environment: 'Sandbox', appAccountToken: person }),
        ),
      },
    })
  assert.equal(await shop.apple(test(ANA), NOW), 'ignored')
  assert.equal(await ledger.find('apple', ORIGINAL), null)
  const testers = open([BEN])
  assert.equal(await testers.shop.apple(test(BEN), NOW), 'kept')
})
