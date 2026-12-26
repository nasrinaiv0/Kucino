import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { ENOUGH } from '../../apps/api/storage/popular.ts'
import type { Store } from '../../apps/api/store.ts'
import { finish, setup, snapshot, verified } from './fixture.ts'

const KIN = { dish: 'dish', dish_beef: 'dish', other: 'other' }
const people = (count: number, from = 0) => Array.from({ length: count }, (_, n) => `person-${from + n}`)
function cook(store: Store, owner: string) {
  const { id } = store.start(owner, randomUUID(), snapshot())
  store.event(owner, id, randomUUID(), 1, verified)
  return store.complete(owner, id, randomUUID(), 2, finish)
}

test('a dish is counted once for each person, whichever version they love', (t) => {
  const { store } = setup(t)
  assert.deepEqual(store.popular(KIN), [])
  for (const owner of people(ENOUGH)) {
    store.bookmark(owner, 'dish', 'v1')
    store.bookmark(owner, 'dish', 'v2')
    store.bookmark(owner, 'dish_beef', 'v1')
  }
  assert.deepEqual(store.popular(KIN), [{ dish: 'dish', loved: ENOUGH, cooked: 0, both: 0 }])
  // Taken back: too few are left to say anything.
  store.bookmark('person-0', 'dish', null)
  store.bookmark('person-0', 'dish_beef', null)
  assert.deepEqual(store.popular(KIN), [])
})

test('only a finished dish is cooked, once for each person, and few people stay unseen', (t) => {
  const { store } = setup(t)
  const cooks = people(ENOUGH + 1)
  for (const owner of cooks.slice(1)) {
    cook(store, owner)
    cook(store, owner)
  }
  // Started is not cooked.
  store.start('person-0', randomUUID(), snapshot())
  assert.deepEqual(store.popular(KIN), [{ dish: 'dish', loved: 0, cooked: ENOUGH, both: 0 }])
  for (const owner of cooks) store.bookmark(owner, 'dish', 'v1')
  assert.deepEqual(store.popular(KIN), [{ dish: 'dish', loved: ENOUGH + 1, cooked: ENOUGH, both: ENOUGH }])
  // Loved by people who never cooked it: loved by many, a best choice of nobody.
  for (const owner of people(ENOUGH, 50)) store.bookmark(owner, 'other', 'v1')
  assert.deepEqual(
    store.popular(KIN).find(({ dish }) => dish === 'other'),
    { dish: 'other', loved: ENOUGH, cooked: 0, both: 0 },
  )
  assert.deepEqual(store.popular({}), [])
})

test('hearts leave with the person who erases everything, and nobody else loses one', (t) => {
  const { store } = setup(t)
  for (const owner of people(ENOUGH + 1)) store.bookmark(owner, 'dish', 'v1')
  store.forget('person-0')
  assert.deepEqual(store.bookmarks('person-0'), [])
  assert.equal(store.bookmarks('person-1').length, 1)
  assert.equal(store.popular(KIN)[0]?.loved, ENOUGH)
  store.forget('person-1')
  assert.deepEqual(store.popular(KIN), [])
})
