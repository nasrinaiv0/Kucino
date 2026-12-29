/** The page reads the shop's words without a library. It has to read them exactly as the server's rules do. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type Accepted,
  accepted,
  type News,
  news,
  readAccepted,
  readNews,
} from '../../packages/contracts/shop.ts'

const offer = { plan: 'monthly', price: '¤ 1.23', period: 'month', title: 'Made-up' }
const apple = { store: 'apple', proof: 'a'.repeat(100) }
const google = { store: 'google', proof: 'g'.repeat(20) }
const said: unknown[] = [
  ...[
    null,
    7,
    'plans',
    [],
    {},
    { plans: [] },
    { plans: null },
    { plans: [offer] },
    { plans: [offer, offer] },
  ],
  ...[
    { plans: [offer, offer, offer] },
    { plans: [offer], waiting: true },
    { plans: [{ ...offer, more: 1 }] },
  ],
  ...[{ price: '  ¤ 1  ' }, { price: ' ' }, { price: '1'.repeat(40) }, { price: '1'.repeat(41) }].map(
    (odd) => ({
      plans: [{ ...offer, ...odd }],
    }),
  ),
  ...[{ plan: 'weekly' }, { period: 'week' }, { title: '' }, { title: 't'.repeat(81) }, { price: 5 }].map(
    (odd) => ({
      plans: [{ ...offer, ...odd }],
    }),
  ),
  ...[
    { waiting: true },
    { waiting: false },
    { cancelled: true },
    { cancelled: 1 },
    { waiting: true, more: 1 },
  ],
  ...[{ failed: 'busy' }, { failed: 'odd' }, { failed: null }],
  ...[apple, google].flatMap((bought) => [
    { bought },
    ...['yearly', 'weekly', undefined, null].map((plan) => ({ bought: { ...bought, plan } })),
    ...[1, 19, 99, 2000, 2001, 16_000, 16_001].map((long) => ({
      bought: { ...bought, proof: 'x'.repeat(long) },
    })),
    ...[
      { proof: `${bought.proof}!` },
      { proof: `${bought.proof}\n` },
      { proof: 1 },
      { store: 'web' },
      { more: 1 },
    ].map((odd) => ({ bought: { ...bought, ...odd } })),
  ]),
]
/** As it is sent on: a plan that is there without a value is no plan. */
const sent = (read: unknown): unknown => JSON.parse(JSON.stringify(read))
test('what the phone says is read as the rules read it', () => {
  for (const one of said) {
    const rule = news.safeParse(one)
    assert.deepEqual(readNews(one), sent(rule.success ? rule.data : null), JSON.stringify(one)?.slice(0, 90))
  }
})
test('what the server found is read as the rules read it', () => {
  const good = { plan: 'yearly', until: 1_800_000_000_000, finish: '12', test: false }
  const odd = [
    ...[
      {},
      { plan: 'weekly' },
      { until: 0 },
      { until: -1 },
      { until: 1.5 },
      { until: '1' },
      { until: 2 ** 60 },
    ],
    ...[{ finish: null }, { finish: '' }, { finish: '1'.repeat(25) }, { finish: 'a' }, { finish: undefined }],
    ...[{ test: 1 }, { test: true }, { more: 1 }],
  ]
  for (const one of [null, 5, [], ...odd.map((change) => ({ ...good, ...change }))]) {
    const rule = accepted.safeParse(one)
    assert.deepEqual(readAccepted(one), rule.success ? rule.data : null, JSON.stringify(one))
  }
})
test('the types of the two are the same', () => {
  // Checked by the compiler: each can stand where the other is asked for.
  const there: News | undefined = news.safeParse({ waiting: true }).data
  const found: Accepted | undefined = accepted.safeParse(null).data
  assert.deepEqual([there, found], [{ waiting: true }, undefined])
})
