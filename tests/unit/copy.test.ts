import assert from 'node:assert/strict'
import test from 'node:test'
import {
  joinSaves,
  noSaves,
  readChoice,
  readSaves,
  type Saves,
  writeChoice,
  writeSaves,
} from '../../apps/mobile/shell/copy.ts'

const NOW = 1_800_000_000_000
const DAY = 86_400_000
const saves = (items: Saves['items'], since = 0): Saves => ({ since, items })

test('the latest change to each recipe wins, on both devices alike', () => {
  const phone = saves({ adobo: { version: '1', at: 5, on: true }, laing: { version: '1', at: 9, on: false } })
  const tablet = saves({
    adobo: { version: '1', at: 7, on: false },
    laing: { version: '1', at: 3, on: true },
  })
  const both = joinSaves(phone, tablet)
  assert.deepEqual(both.items, {
    adobo: { version: '1', at: 7, on: false },
    laing: { version: '1', at: 9, on: false },
  })
  assert.equal(writeSaves(both), writeSaves(joinSaves(tablet, phone)))
})
test('forgetting a profile empties the copy, and an old device cannot fill it again', () => {
  const old = saves({ adobo: { version: '1', at: 5, on: true } })
  assert.deepEqual(joinSaves(old, noSaves(6)), noSaves(6))
  const later = saves({ laing: { version: '1', at: 8, on: true } })
  assert.deepEqual(Object.keys(joinSaves(later, noSaves(6)).items), ['laing'])
})
test('a copy is written and read back the same', () => {
  const all = saves({ adobo: { version: 'wikibooks.4630209.1', at: 5, on: true } }, 2)
  assert.deepEqual(readSaves(writeSaves(all), NOW), all)
  const choice = { at: 5, value: 'dark' }
  assert.deepEqual(readChoice(writeChoice(choice), NOW), choice)
})
test('what cannot be read is left out', () => {
  for (const raw of [undefined, null, 5, '', '{', '[]', '{"items":[]}', '{"items":5}'])
    assert.deepEqual(readSaves(raw, NOW), noSaves())
  const good = { version: '1', at: 5, on: true }
  const raw = JSON.stringify({
    since: NOW + 2 * DAY,
    items: {
      adobo: good,
      'No such/id': good,
      ahead: { ...good, at: NOW + 2 * DAY },
      negative: { ...good, at: -1 },
      half: { ...good, at: 1.5 },
      strange: { ...good, version: '<b>' },
      unsure: { ...good, on: 'yes' },
      empty: null,
    },
  })
  assert.deepEqual(readSaves(raw, NOW), saves({ adobo: good }))
  for (const text of [undefined, '{}', '{"at":1}', '{"at":1,"value":5}', '{"at":"1","value":"a"}'])
    assert.equal(readChoice(text, NOW), null)
})
test('the largest copy fits the room that the app gives it', () => {
  const items: Saves['items'] = {}
  for (let i = 0; i < 700; i++)
    items[`${i}`.padStart(64, 'a')] = { version: 'v'.repeat(32), at: NOW - i, on: false }
  const text = writeSaves(saves(items, NOW - DAY))
  assert.ok(Buffer.byteLength(text) <= 65_536, `${Buffer.byteLength(text)} bytes`)
  assert.ok(text.includes(`${0}`.padStart(64, 'a')))
})
