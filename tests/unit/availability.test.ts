import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  demoAvailability,
  type MarketTarget,
  type ReviewEvidence,
  reviewMarket,
} from '../../packages/domain/availability.ts'

const now = Date.UTC(2026, 11, 21)
const edition = 'sample@edition.1'
const candidate: MarketTarget = {
  market: 'FR',
  channel: 'web',
  buildSha256: 'a'.repeat(64),
  editions: [edition],
}

test('the local demo remains open worldwide even while market evidence is missing', () => {
  for (const market of ['FR', 'IT', 'PH', 'JP', 'KE', 'BR', 'NZ', 'CA']) {
    const gate = reviewMarket({ ...candidate, market }, [], now)
    assert.equal(gate.status, 'blocked')
    assert.equal(gate.productionEnabled, false)
    assert.ok(gate.missing.some((r) => r.area === 'local-law'))
  }
  assert.equal(demoAvailability.audience, 'worldwide')
  assert.equal(demoAvailability.requiresCountry, false)
  assert.equal(demoAvailability.usesLocation, false)
  assert.equal(demoAvailability.infersCulture, false)
  assert.equal(demoAvailability.productionEnabled, false)
  assert.equal(Reflect.set(demoAvailability, 'requiresCountry', true), false)
})

test('each distribution channel and local market needs its own evidence', () => {
  const areas = (market: string, channel: MarketTarget['channel']) =>
    reviewMarket({ ...candidate, market, channel }, [], now).missing.map((r) => r.area)
  const fr = areas('FR', 'web')
  assert.ok(fr.includes('french-language-and-trackers'))
  assert.ok(fr.includes('web-distribution'))
  assert.ok(!fr.includes('apple-review'))
  const it = areas('IT', 'ios')
  assert.ok(it.includes('italian-language-and-trackers'))
  assert.ok(it.includes('apple-review'))
  const ph = areas('PH', 'android')
  assert.ok(ph.includes('philippine-data-and-food-law'))
  assert.ok(ph.includes('google-play-review'))
  for (const area of ['privacy', 'language', 'accessibility', 'security', 'cross-border-law'] as const) {
    assert.ok(areas('JP', 'web').includes(area))
  }
})

const checks: Pick<ReviewEvidence, 'area' | 'edition'>[] = [
  { area: 'local-law' },
  { area: 'privacy' },
  { area: 'cross-border-law' },
  { area: 'language' },
  { area: 'accessibility' },
  { area: 'security' },
  { area: 'web-distribution' },
  { area: 'french-language-and-trackers' },
  { area: 'culinary-provenance', edition },
  { area: 'food-safety', edition },
  { area: 'content-rights', edition },
]
const evidence: ReviewEvidence[] = checks.map((check, i) => ({
  ...check,
  market: 'FR',
  channel: 'web',
  buildSha256: 'a'.repeat(64),
  decision: 'signed',
  evidenceSha256: 'b'.repeat(64),
  humanSignoffId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  reviewedAt: now - 100,
  expiresAt: now + 100,
}))

test('every edition needs provenance, rights and food review independent of the release territory', () => {
  const updated = 'sample@edition.2'
  const result = reviewMarket({ ...candidate, editions: [edition, updated] }, evidence, now)
  assert.equal(result.status, 'blocked')
  assert.deepEqual(result.missing.map((r) => r.area).sort(), [
    'content-rights',
    'culinary-provenance',
    'food-safety',
  ])
  assert.ok(result.missing.every((r) => r.edition === updated))
})

test('a complete synthetic evidence bundle still requires human release review and grants no permission', () => {
  const result = reviewMarket(candidate, evidence, now)
  assert.deepEqual(result.missing, [])
  assert.equal(result.status, 'awaiting-human-review')
  assert.equal(result.productionEnabled, false)
  for (const change of [{ market: 'IT' }, { channel: 'ios' as const }, { buildSha256: 'f'.repeat(64) }]) {
    const mismatch = reviewMarket({ ...candidate, ...change }, evidence, now)
    assert.equal(mismatch.status, 'blocked')
    assert.ok(mismatch.missing.some((r) => r.area === 'culinary-provenance'))
  }
})

test('future, expired, conflicting, withdrawn or untraceable reviews keep gates closed', () => {
  const first = evidence[0]
  assert.ok(first)
  for (const change of [
    { reviewedAt: now + 1 },
    { expiresAt: now },
    { decision: 'withdrawn' as const },
    { humanSignoffId: '' },
    { evidenceSha256: 'no' },
    { expiresAt: Number.POSITIVE_INFINITY },
  ]) {
    const records: ReviewEvidence[] = [{ ...first, ...change }, ...evidence.slice(1)]
    assert.equal(reviewMarket(candidate, records, now).status, 'blocked')
  }
  assert.equal(
    reviewMarket(candidate, [...evidence, { ...first, decision: 'withdrawn' }], now).status,
    'blocked',
  )
  assert.equal(reviewMarket(candidate, evidence, now + 100).status, 'blocked')
})

test('a wildcard market, ambiguous candidate, absent editions or invalid clock cannot be reviewed', () => {
  for (const change of [
    { market: '*' },
    { market: 'FR,IT' },
    { channel: 'other' },
    { channel: ['web'] },
    { buildSha256: 'draft' },
    { editions: [] },
    { editions: [edition, edition] },
    { editions: ['*'] },
  ]) {
    assert.throws(() => reviewMarket({ ...candidate, ...change } as MarketTarget, evidence, now), RangeError)
  }
  assert.throws(() => reviewMarket(candidate, evidence, Number.NaN), RangeError)
})

test('malformed evidence cannot masquerade as an opaque identifier through string conversion', () => {
  const first = evidence[0]
  assert.ok(first)
  for (const malformed of [
    { humanSignoffId: [first.humanSignoffId] },
    { evidenceSha256: [first.evidenceSha256] },
  ]) {
    const row = { ...first, ...malformed } as unknown as ReviewEvidence
    assert.equal(reviewMarket(candidate, [row, ...evidence.slice(1)], now).status, 'blocked')
  }
})
