import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, test } from 'node:test'
import {
  closed,
  daysFull,
  firstDays,
  heartsFull,
  limited,
  readDoor,
  setDoor,
} from '../../apps/mobile/account/door.ts'
import { GUEST } from '../../packages/contracts/account.ts'

afterEach(() => setDoor(closed()))
const days = (...names: string[]) => Object.fromEntries(names.map((name) => [name, { dinner: 'adobo' }]))

const ID = '00000000-0000-4000-8000-000000000001'
test('where nobody can sign in, nobody is held to a limit', () => {
  assert.deepEqual([limited(), heartsFull(500)], [false, false])
  assert.equal(daysFull(days(), days('1', '2', '3', '4', '5')), false)
})
test('without signing in 20 dishes and 3 days are kept, and what was there before stays', () => {
  setDoor({ person: null, accounts: true, guest: GUEST })
  assert.deepEqual([heartsFull(19), heartsFull(20)], [false, true])
  assert.equal(daysFull(days('1', '2'), days('1', '2', '3')), false)
  assert.equal(daysFull(days('1', '2', '3'), days('1', '2', '3', '4')), true)
  // A week from before there was a limit can still be changed and shortened.
  assert.equal(daysFull(days('1', '2', '3', '4', '5'), days('1', '2', '3', '4')), false)
  assert.deepEqual(Object.keys(firstDays(days('4'), days('1', '2', '3', '4'))), ['1', '2', '4'])
  assert.deepEqual(Object.keys(firstDays(days('2', '3', '4', '5'), days('1', '2', '3', '4', '5'))), [
    ...['2', '3', '4', '5'],
  ])
})
test('somebody signed in has no limit', () => {
  setDoor({ person: { id: ID, email: 'ana@kucino.test' }, accounts: true, guest: GUEST })
  assert.deepEqual([limited(), heartsFull(500)], [false, false])
  assert.equal(daysFull(days(), days('1', '2', '3', '4')), false)
})
test('the copy of the door on the device is read with care', () => {
  for (const odd of [null, 7, 'x', {}, { person: { email: 'a@b.c', admin: true } }])
    assert.deepEqual(readDoor(odd), closed())
  assert.deepEqual(readDoor({ accounts: true, person: { email: 5, admin: true } }).person, null)
  // What an older copy still says beside the address is not carried on.
  assert.deepEqual(readDoor({ accounts: true, person: { id: ID, email: 'a@b.c', admin: true } }).person, {
    ...{ id: ID, email: 'a@b.c' },
  })
  // A copy from before the account had its number: the server says it at the next start.
  assert.deepEqual(readDoor({ accounts: true, person: { email: 'a@b.c' } }).person, null)
})
test('no text of the app speaks of a guest or an admin', () => {
  // A catalogue holds the English of every text, and the tests fail when one is missing from it.
  const texts = Object.keys(JSON.parse(readFileSync('apps/mobile/locales/de.json', 'utf8')))
  assert.ok(texts.length > 500)
  assert.deepEqual(
    texts.filter((text) => /\bguests?\b|\badmin/i.test(text)),
    [],
  )
})
