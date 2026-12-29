import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Needs, Shop, type ShopState } from '../../apps/mobile/plans/shop.ts'
import type { Accepted, Bought, Order } from '../../packages/contracts/shop.ts'
import { ANA, NOW } from './shop-made.ts'

// Invented price texts. No real price is written anywhere in this repository.
const OFFERS = [
  { plan: 'monthly', price: '¤ 1.23', period: 'month', title: 'Made-up monthly' },
  { plan: 'yearly', price: '¤ 9.87', period: 'year', title: 'Made-up yearly' },
] as const
const PROOF: Bought = { store: 'apple', proof: 'a'.repeat(120) }
const YES: Accepted = { plan: 'monthly', until: NOW, finish: '77', test: false }
const refusal = (status: number, code: string) => Object.assign(new Error(code), { status, code })

function open(answer: (proof: Bought) => Promise<Accepted> = async () => YES) {
  const sent: Order[] = []
  const seen: ShopState['kind'][] = []
  let hear: (said: unknown) => void = () => {}
  let giveUp: () => void = () => {}
  const needs: Needs = {
    wire: {
      send: (order) => void sent.push(order),
      listen(heard) {
        hear = heard
        return () => {}
      },
    },
    accept: answer,
    patience(then) {
      giveUp = then
      return () => {
        giveUp = () => {}
      }
    },
  }
  const shop = new Shop(needs)
  shop.watch((state) => void seen.push(state.kind))
  return { shop, sent, seen, say: (said: unknown) => hear(said), tire: () => giveUp() }
}
/** Read afresh each time: an earlier check must not narrow what a later one may find. */
const kind = (shop: Shop): ShopState['kind'] => shop.state.kind
const settled = () => new Promise((done) => setImmediate(done))

test('in a browser there is no shop, and nothing is ever sent', () => {
  const shop = new Shop({ wire: null, accept: async () => YES, patience: () => () => {} })
  shop.plans()
  shop.restore()
  shop.buy('monthly', ANA)
  assert.deepEqual(shop.state, { kind: 'absent' })
})

test("the store's own price text is shown, and without an answer there is no price and no buying", () => {
  const { shop, sent, say, tire } = open()
  assert.equal(kind(shop), 'closed')
  shop.plans()
  assert.equal(kind(shop), 'asking')
  shop.buy('monthly', ANA)
  assert.deepEqual(sent, [{ do: 'plans' }])
  tire()
  assert.deepEqual(shop.state, { kind: 'silent' })
  shop.buy('monthly', ANA)
  assert.equal(sent.length, 1)
  // "Try again".
  shop.plans()
  say({ plans: [] })
  assert.deepEqual(shop.state, { kind: 'silent' })
  shop.plans()
  say({ failed: 'unavailable' })
  assert.deepEqual(shop.state, { kind: 'silent' })
  shop.plans()
  say({ plans: [OFFERS[0], OFFERS[0]] })
  assert.deepEqual(shop.state, { kind: 'offers', offers: [OFFERS[0]] })
  shop.plans()
  say({ plans: OFFERS })
  assert.deepEqual(shop.state, { kind: 'offers', offers: [...OFFERS] })
  // The answer came, so the patience that was running is called off.
  tire()
  assert.equal(kind(shop), 'offers')
})

test('what the app says is checked, and anything else is not heard', () => {
  const { shop, say } = open()
  shop.plans()
  for (const wrong of [
    null,
    'plans',
    { plans: [{ ...OFFERS[0], price: '' }] },
    { plans: [{ ...OFFERS[0], plan: 'weekly' }] },
    { plans: [...OFFERS], more: 1 },
    { plans: [...OFFERS, ...OFFERS] },
    { bought: { store: 'apple', proof: 'short' } },
    { bought: { store: 'amazon', proof: 'a'.repeat(200) } },
    { failed: 'Your card was declined' },
    { waiting: false },
  ]) {
    say(wrong)
    assert.equal(kind(shop), 'asking', JSON.stringify(wrong))
  }
})

test('buying: the sheet, the proof to the server, and "finish" only after the server said yes', async () => {
  let release: (value: Accepted) => void = () => {}
  const { shop, sent, seen, say } = open(
    () =>
      new Promise((done) => {
        release = done
      }),
  )
  shop.plans()
  say({ plans: OFFERS })
  shop.buy('yearly', ANA)
  assert.deepEqual(sent.at(-1), { do: 'buy', plan: 'yearly', person: ANA })
  assert.equal(kind(shop), 'buying')
  say({ bought: PROOF })
  await settled()
  assert.equal(kind(shop), 'checking')
  assert.equal(
    sent.some((order) => order.do === 'finish'),
    false,
  )
  release(YES)
  await settled()
  assert.deepEqual(shop.state, { kind: 'owned', plan: 'monthly', until: NOW, test: false })
  assert.deepEqual(sent.at(-1), { do: 'finish', id: '77' })
  assert.deepEqual(seen, ['asking', 'offers', 'buying', 'checking', 'owned'])
  // Owned stays owned, whatever the app says next.
  say({ failed: 'refused' })
  say({ plans: [] })
  assert.equal(kind(shop), 'owned')
})

test('cancelling goes back to the offers, and waiting for a yes owns nothing', () => {
  const { shop, say } = open()
  shop.plans()
  say({ plans: OFFERS })
  shop.buy('monthly', ANA)
  say({ cancelled: true })
  assert.equal(kind(shop), 'offers')
  shop.buy('monthly', ANA)
  say({ waiting: true })
  assert.deepEqual(shop.state, { kind: 'waiting', offers: [...OFFERS] })
  shop.buy('monthly', ANA)
  assert.equal(kind(shop), 'waiting')
})

test('a refusal by the server is shown and never finished; "no answer" can be tried again', async () => {
  let fail: unknown = refusal(403, 'shop_other_person')
  const { shop, sent, say } = open(async () => {
    if (fail) throw fail
    return { ...YES, finish: null }
  })
  say({ bought: PROOF })
  await settled()
  assert.deepEqual(shop.state, { kind: 'refused', why: 'shop_other_person', again: false, offers: [] })
  shop.again()
  await settled()
  assert.equal(kind(shop), 'refused')
  for (const [error, reason] of [
    [refusal(401, 'sign_in'), 'sign_in'],
    [refusal(503, 'shop_unavailable'), 'away'],
    [new TypeError('fetch failed'), 'away'],
    [refusal(500, 'anything else'), 'away'],
  ] as const) {
    fail = error
    say({ bought: PROOF })
    await settled()
    assert.deepEqual(shop.state, { kind: 'refused', why: reason, again: true, offers: [] })
  }
  assert.deepEqual(sent, [])
  fail = null
  shop.again()
  await settled()
  assert.equal(kind(shop), 'owned')
  // Google needs no "finish": the server told Google itself.
  assert.deepEqual(sent, [])
})

test('restoring, and a purchase that arrives without anybody pressing a button', async () => {
  const { shop, sent, say } = open()
  shop.restore()
  assert.deepEqual(sent, [{ do: 'restore' }])
  assert.equal(kind(shop), 'restoring')
  shop.restore()
  assert.equal(sent.length, 1)
  say({ failed: 'nothing' })
  assert.deepEqual(shop.state, { kind: 'refused', why: 'nothing', again: false, offers: [] })
  const other = open()
  other.say({ bought: PROOF })
  other.say({ bought: PROOF })
  await settled()
  assert.equal(kind(other.shop), 'owned')
  assert.deepEqual(other.sent, [{ do: 'finish', id: '77' }])
  other.shop.manage()
  assert.deepEqual(other.sent.at(-1), { do: 'manage' })
})

test('the shop is fetched late: nothing the app opens with imports it', async () => {
  const { readdir, readFile } = await import('node:fs/promises')
  const files = await readdir('apps/mobile', { recursive: true })
  for (const file of files) {
    if (!file.endsWith('.ts') || (file.startsWith('plans/') && !/gate|now|state/.test(file))) continue
    const source = await readFile(`apps/mobile/${file}`, 'utf8')
    // `import('./plans/open.ts')` when the plan page opens is the only way in. Whether a plan is
    // needed (gate, now, state) has to be known from the start, and is only a rule and a few words.
    assert.doesNotMatch(source, /from\s+'[^']*\/plans\/(?!gate|now|state)[^']*'|contracts\/shop/, file)
  }
})
