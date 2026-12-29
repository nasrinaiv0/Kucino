/** The terms prepared for the day plans are sold: complete, and shown to nobody before that day. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Documents } from '../../packages/contracts/legal.ts'
import { APPLE_TERMS } from '../../packages/domain/legal.ts'

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
const published = Documents.parse(JSON.parse(read('content/legal/documents.json')))
const draft: unknown = JSON.parse(read('docs/legal/drafts/terms-plans.json'))
const words = JSON.stringify(draft)

test('the draft cannot be published as it is: it has no version and its day is open', () => {
  assert.ok(!Documents.safeParse({ ...published, terms: draft }).success)
  assert.match(words, /This version applies from \[THE DAY PLANS ARE SOLD\]/)
  // With a version and a day it has the form of a published text.
  const dated = { ...Object(draft), version: '2027-01-01.1' }
  assert.ok(Documents.safeParse({ ...published, terms: dated }).success)
  assert.ok(!JSON.stringify(published).includes('Kucino Premium'))
})
test('the draft says what a plan is, what it gives, how it renews and how it ends', () => {
  for (const said of [
    'Kucino Premium Monthly lasts 1 month.',
    'Kucino Premium Yearly lasts 1 year.',
    'as many saved dishes as you like, and the whole week planned',
    'shows the price before you buy',
    'renews by itself for the same length',
    'at least 24 hours before the plan renews',
    'does not cancel a plan',
    'Restore purchase',
    'refunds',
    'rights as a consumer',
    APPLE_TERMS,
  ])
    assert.ok(words.includes(said), said)
})
test('the draft no longer says that nothing is sold, and names no price and no other phone platform', () => {
  assert.doesNotMatch(words, /sells nothing|is free and|nothing to buy|costs money/i)
  assert.doesNotMatch(words, /[$€£₱]\s?\d|\d\s?(?:USD|EUR|PHP|pesos|dollars|euros)/i)
  assert.doesNotMatch(words, /android|google play/i)
})
