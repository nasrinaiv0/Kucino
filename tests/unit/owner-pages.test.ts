/** The owner site's pure parts: days, changes, the plan in words, finding a dish, the address of a page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { difference, moved, same, toggled } from '../../apps/owner/changes.ts'
import { ago, endOfDay, longDay, moment, monthsOn, readDay, shortDay } from '../../apps/owner/dates.ts'
import { endOf, standingOf } from '../../apps/owner/people/plan.ts'
import { hrefOf, readRoute } from '../../apps/owner/route.ts'
import { lineOf, previewOf } from '../../apps/owner/settings/draft.ts'
import { found } from '../../apps/owner/settings/find.ts'
import { carried, keep, shaped, whole } from '../../apps/owner/setup.ts'
import type { OwnerPerson } from '../../packages/contracts/owner.ts'

const UTC = { timeZone: 'UTC' }
const NOW = new Date('2026-12-29T10:12:00Z')

test('days are said as people say them', () => {
  const said = (at: string) => ago(new Date(at), NOW, UTC)
  assert.equal(said('2026-12-29T00:01:00Z'), 'Today')
  // A clock that is ahead somewhere is no day in the future.
  assert.equal(said('2026-12-30T00:01:00Z'), 'Today')
  assert.equal(said('2026-12-28T23:59:00Z'), 'Yesterday')
  assert.equal(said('2026-12-23T12:00:00Z'), '6 days ago')
  assert.equal(said('2026-12-22T12:00:00Z'), '22 Dec')
  assert.equal(said('2025-09-02T12:00:00Z'), '2 Sep 2025')
  assert.equal(shortDay(new Date('2027-01-29T12:00:00Z'), NOW, UTC), '29 Jan 2027')
  assert.equal(longDay(new Date('2027-01-29T12:00:00Z'), UTC), '29 January 2027')
  assert.equal(moment(NOW, NOW, UTC), '29 Dec, 10:12')
  // The day is the reader's: ten in the evening in London is tomorrow in Manila.
  assert.equal(moment(new Date('2026-12-29T22:00:00Z'), NOW, { timeZone: 'Asia/Manila' }), '30 Dec, 06:00')
})
test('a month and a year end on a day that exists', () => {
  const day = (year: number, month: number, date: number) => new Date(year, month - 1, date, 9)
  const parts = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  assert.deepEqual(parts(monthsOn(day(2026, 12, 29), 1)), [2027, 1, 29])
  assert.deepEqual(parts(monthsOn(day(2027, 1, 31), 1)), [2027, 2, 28])
  assert.deepEqual(parts(monthsOn(day(2028, 2, 29), 12)), [2029, 2, 28])
  const month = endOf('month', null, day(2026, 12, 29))
  assert.ok(month.kind === 'at')
  assert.deepEqual([...parts(month.until), month.until.getHours()], [2027, 1, 29, 23])
  assert.deepEqual(endOf('always', null, NOW), { kind: 'never' })
  assert.deepEqual(endOf('day', null, NOW), { kind: 'missing' })
  assert.deepEqual(endOf('day', new Date(NOW.getTime() - 3 * 86_400_000), NOW), { kind: 'missing' })
  assert.deepEqual(endOf('day', NOW, NOW), { kind: 'at', until: endOfDay(NOW) })
  assert.deepEqual(parts(readDay('2027-02-28') ?? new Date(0)), [2027, 2, 28])
  for (const text of ['', '2027-02-30', '28/02/2027', '2027-2-8']) assert.equal(readDay(text), null, text)
})
test('what changed is seen, and what only looks new is not', () => {
  assert.ok(same({ a: 1, b: ['x', null] }, { b: ['x', null], a: 1 }))
  for (const [a, b] of [
    [{ a: 1 }, { a: 2 }],
    [{ a: 1 }, { a: 1, b: undefined }],
    [
      ['x', 'y'],
      ['y', 'x'],
    ],
    [[], {}],
    [null, {}],
  ])
    assert.ok(!same(a, b), JSON.stringify([a, b]))
  assert.deepEqual(toggled(['a', 'b'], 'a'), ['b'])
  assert.deepEqual(toggled(['a'], 'b'), ['a', 'b'])
  assert.deepEqual(moved(['a', 'b', 'c'], 'c', -1), ['a', 'c', 'b'])
  assert.deepEqual(moved(['a', 'b', 'c'], 'a', 1), ['b', 'a', 'c'])
  for (const [id, by] of [
    ['a', -1],
    ['c', 1],
    ['z', 1],
  ] as const)
    assert.deepEqual(moved(['a', 'b', 'c'], id, by), ['a', 'b', 'c'], id)
  assert.deepEqual(difference(['a', 'b'], ['b', 'c', 'd']), { added: 2, taken: 1 })
})
test('the plan of a person in words, and what may be done about it', () => {
  const person = (more: Partial<OwnerPerson>): OwnerPerson => ({
    ...{ id: 'x', email: 'ana@example.com', joined: '2026-12-01T00:00:00Z', lastSeen: null, owner: false },
    ...{ plan: 'free', source: null, until: null, hearts: 0, meals: 0, ...more },
  })
  const until = '2027-01-29T12:00:00Z'
  assert.deepEqual(standingOf(person({})), { kind: 'free', about: '' })
  assert.deepEqual(standingOf(person({ plan: 'premium', source: 'gift', until })), {
    kind: 'gift',
    about: 'A gift, until 29 January 2027.',
  })
  assert.deepEqual(standingOf(person({ plan: 'premium', source: 'gift' })).about, 'A gift, with no end.')
  assert.deepEqual(standingOf(person({ plan: 'premium', source: 'google', until })), {
    kind: 'bought',
    about: 'Bought in Google Play, paid until 29 January 2027. It can only be changed there.',
  })
  // What was bought and has ended is over: a gift may follow.
  assert.deepEqual(standingOf(person({ source: 'apple', until })), {
    kind: 'free',
    about: 'Premium ended on 29 January 2027.',
  })
})
test('the preview of the notice says why Home shows nothing', () => {
  const none = { en: '', fil: '', it: '', until: null }
  assert.equal(previewOf(none, 'en', '2026-12-29').kind, 'none')
  const some = { ...none, en: 'Hello', it: 'Ciao', until: '2026-12-29' }
  assert.deepEqual(previewOf(some, 'it', '2026-12-29'), { kind: 'line', text: 'Ciao' })
  assert.deepEqual(previewOf(some, 'fil', '2026-12-29'), { kind: 'line', text: 'Hello' })
  assert.match(JSON.stringify(previewOf(some, 'en', '2026-12-30')), /last day is over/)
  assert.match(JSON.stringify(previewOf({ ...none, it: 'Ciao' }, 'en', '2026-12-29')), /no English line/)
  assert.equal(lineOf('  <b>two\nlines\t '), 'b two lines')
})
test('a dish is found without its accents, the closest name first', () => {
  const menu = ['Phở bò', 'Beef pho', 'Crème brûlée', 'Euphoria'].map((name) => ({ name }))
  const names = (query: string) => found(menu, query).map(({ name }) => name)
  assert.deepEqual(names('pho'), ['Phở bò', 'Beef pho', 'Euphoria'])
  assert.deepEqual(names(' BRULEE '), ['Crème brûlée'])
  assert.equal(names('').length, 4)
  assert.deepEqual(names('zzz'), [])
})
test('the address names the page, and anything else is the list of people', () => {
  const id = '7b1c0000-0000-4000-8000-00000000000a'
  assert.deepEqual(readRoute(`#people/${id}`), { page: 'people', id })
  for (const hash of ['', '#', '#people', '#people/7', '#people/../settings', '#owners'])
    assert.deepEqual(readRoute(hash), { page: 'people', id: null }, hash)
  assert.deepEqual(readRoute('#settings'), { page: 'settings' })
  assert.deepEqual(readRoute(hrefOf({ page: 'people', id })), { page: 'people', id })
  assert.equal(hrefOf({ page: 'history' }), '#history')
})

test('the set-up code is written in fours while it is typed, and goes along only during the set-up', () => {
  assert.equal(shaped('abcd'), 'ABCD')
  assert.equal(shaped('abcde'), 'ABCD-E')
  assert.equal(shaped(' k7mq-2xvn 9hbt '), 'K7MQ-2XVN-9HBT')
  assert.equal(shaped('K7MQ2XVN9HBTZZZZ'), 'K7MQ-2XVN-9HBT')
  assert.equal(shaped('<b>!'), 'B')
  assert.equal(shaped(''), '')
  assert.deepEqual(['K7MQ-2XVN-9HBT', 'k7mq2xvn9hbt', 'K7MQ-2XVN-9HB', '', '------------'].map(whole), [
    true,
    true,
    false,
    false,
    false,
  ])
  // Nothing is sent with a call until a set-up began, and nothing after it is over.
  assert.deepEqual(carried(), {})
  keep('K7MQ-2XVN-9HBT')
  assert.deepEqual(carried(), { setup: 'K7MQ-2XVN-9HBT' })
  keep('')
  assert.deepEqual(carried(), {})
})
