import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import {
  closed,
  daysFull,
  firstDays,
  heartsFull,
  isGuest,
  readDoor,
  setDoor,
} from '../../apps/mobile/account/door.ts'
import { GUEST } from '../../packages/contracts/account.ts'

afterEach(() => setDoor(closed()))
const days = (...names: string[]) => Object.fromEntries(names.map((name) => [name, { dinner: 'adobo' }]))

test('where nobody can sign in, nobody is held to what a guest may keep', () => {
  assert.deepEqual([isGuest(), heartsFull(500)], [false, false])
  assert.equal(daysFull(days(), days('1', '2', '3', '4', '5')), false)
})
test('a guest keeps 20 dishes and 3 days, and what was there before stays', () => {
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
  setDoor({ person: { email: 'ana@kucino.test', admin: false }, accounts: true, guest: GUEST })
  assert.deepEqual([isGuest(), heartsFull(500)], [false, false])
  assert.equal(daysFull(days(), days('1', '2', '3', '4')), false)
})
test('the copy of the door on the device is read with care', () => {
  for (const odd of [null, 7, 'x', {}, { person: { email: 'a@b.c', admin: true } }])
    assert.deepEqual(readDoor(odd), closed())
  assert.deepEqual(readDoor({ accounts: true, person: { email: 5, admin: true } }).person, null)
  assert.deepEqual(readDoor({ accounts: true, person: { email: 'a@b.c', admin: 'yes' } }).person, {
    ...{ email: 'a@b.c', admin: false },
  })
})
