import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  daysFrom,
  fromOrder,
  inOrder,
  keyOf,
  planned,
  readWeek,
  withMeal,
} from '../../apps/mobile/week/days.ts'

/** Runs in another time zone and always comes back. */
function within<T>(zone: string, work: () => T) {
  const before = process.env.TZ
  process.env.TZ = zone
  try {
    return work()
  } finally {
    if (before === undefined) delete process.env.TZ
    else process.env.TZ = before
  }
}
const today = new Date(2026, 11, 26, 9)
const kept = { '2026-12-26': { lunch: 'adobo' }, '2027-01-01': { dinner: 'sinigang', snack: 'halo' } }

test('a week is seven different days, also when the clocks change', () => {
  for (const [zone, from] of [
    ['Europe/Rome', '2026-03-26T22:30:00Z'],
    ['Europe/Rome', '2026-10-22T22:30:00Z'],
    ['America/New_York', '2026-10-30T03:30:00Z'],
    ['Asia/Manila', '2026-12-26T16:30:00Z'],
  ] as const)
    within(zone, () => {
      const keys = daysFrom(new Date(from)).map(keyOf)
      assert.equal(new Set(keys).size, 7, zone)
      assert.equal(keys[0], keyOf(new Date(from)))
      const [, , last] = (keys[6] ?? '').split('-')
      assert.equal(Number(last), new Date(new Date(from).setDate(new Date(from).getDate() + 6)).getDate())
    })
})
test('a day is the day on the phone and not the one in Greenwich', () => {
  within('Asia/Manila', () => assert.equal(keyOf(new Date('2026-12-26T16:30:00Z')), '2026-12-27'))
  within('America/Los_Angeles', () => assert.equal(keyOf(new Date('2026-12-27T05:00:00Z')), '2026-12-26'))
})
test('a day that has passed drops off, and one beyond the week is not shown', () => {
  const raw = JSON.stringify({
    ...kept,
    '2026-12-25': { lunch: 'kare' },
    '2027-01-02': { lunch: 'kare' },
  })
  assert.deepEqual(readWeek(raw, today), kept)
})
test('what this app did not write is left out, and the rest still counts', () => {
  for (const raw of [null, '', 'no', '[]', '7', '{"2026-12-26":7}', '{"2026-12-26":["adobo"]}'])
    assert.deepEqual(readWeek(raw, today), {})
  const raw = JSON.stringify({
    '2026-12-26': { lunch: 'adobo', brunch: 'kare', dinner: '../x', snack: 3 },
    'the 27th': { lunch: 'kare' },
    __proto__: { lunch: 'kare' },
  })
  assert.deepEqual(readWeek(raw, today), { '2026-12-26': { lunch: 'adobo' } })
})
test('changing one meal leaves the others, and an empty day goes', () => {
  const more = withMeal(kept, '2026-12-26', 'dinner', 'tinola')
  assert.deepEqual(more['2026-12-26'], { lunch: 'adobo', dinner: 'tinola' })
  assert.deepEqual(kept['2026-12-26'], { lunch: 'adobo' })
  assert.deepEqual(withMeal(kept, '2026-12-26', 'lunch', null), { '2027-01-01': kept['2027-01-01'] })
  assert.deepEqual(withMeal(kept, '2026-12-28', 'lunch', null), kept)
})
test('the server is told an order of days, and no dates', () => {
  const order = inOrder(kept, today)
  assert.equal(order.length, 7)
  assert.deepEqual(order[0], { lunch: 'adobo' })
  assert.deepEqual(order[1], {})
  assert.deepEqual(order[6], { dinner: 'sinigang', snack: 'halo' })
  assert.ok(!JSON.stringify(order).includes('2026'))
  assert.deepEqual(fromOrder(order, today), kept)
  assert.equal(planned(kept), 3)
})
test('the planner is not in the copy kept in iCloud, and goes with "Erase my data"', () => {
  assert.ok(!readFileSync('apps/mobile/shell/cloud.ts', 'utf8').includes('kucino-week'))
  assert.match(readFileSync('apps/mobile/main.ts', 'utf8'), /forgetWeek\(\)/)
})
