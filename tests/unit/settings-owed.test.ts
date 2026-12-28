import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lapsed, readOwed, settled, writeOwed } from '../../apps/mobile/settings/owed.ts'

const DAY = 86_400_000
const now = Date.UTC(2026, 11, 28, 12)
const number = '3f2a9c10-7b1d-4e55-9a01-0c1d2e3f4a5b'

test('a note is read back as it was written', () => {
  assert.deepEqual(readOwed(writeOwed(number, now), now), { account: number, at: now })
})
test('no note, a broken one and one that names no profile are nothing', () => {
  assert.equal(readOwed(null, now), null)
  assert.equal(readOwed('', now), null)
  assert.equal(readOwed('{', now), null)
  assert.equal(readOwed('[]', now), null)
  assert.equal(readOwed(JSON.stringify({ account: '', at: now }), now), null)
  assert.equal(readOwed(JSON.stringify({ account: number }), now), null)
  assert.equal(readOwed(JSON.stringify({ account: 7, at: now }), now), null)
  assert.equal(readOwed(JSON.stringify({ account: number, at: 'now' }), now), null)
})
test('a profile number that could not be sent as it stands is refused', () => {
  assert.equal(readOwed(writeOwed('a\r\nX-Other: 1', now), now), null)
  assert.equal(readOwed(writeOwed('x'.repeat(65), now), now), null)
})
test('the note lasts as long as the server’s key for the profile, and no longer', () => {
  assert.ok(readOwed(writeOwed(number, now - 6 * DAY), now))
  assert.equal(readOwed(writeOwed(number, now - 7 * DAY), now), null)
  // A clock set far back since must not keep a note alive for ever.
  assert.equal(readOwed(writeOwed(number, now + 8 * DAY), now), null)
})
test('a note whose time has passed still gives its number, so the person can be told', () => {
  assert.equal(lapsed(writeOwed(number, now - 7 * DAY), now), number)
  assert.equal(lapsed(writeOwed(number, now + 8 * DAY), now), number)
  // One that still holds is not lost, and neither is no note or a broken one.
  assert.equal(lapsed(writeOwed(number, now - 6 * DAY), now), null)
  assert.equal(lapsed(null, now), null)
  assert.equal(lapsed('{', now), null)
  assert.equal(lapsed(writeOwed('a\r\nX-Other: 1', now - 9 * DAY), now), null)
})
test('the server’s answer says whether the note is done with', () => {
  assert.equal(settled(200), 'told')
  assert.equal(settled(204), 'told')
  // Its key no longer opens that profile: asking again cannot help.
  assert.equal(settled(401), 'unknown')
  assert.equal(settled(403), 'unknown')
  // Not reached, too busy, or broken: the note stays and nothing else is sent.
  for (const status of [0, 408, 429, 500, 503]) assert.equal(settled(status), 'later')
})
