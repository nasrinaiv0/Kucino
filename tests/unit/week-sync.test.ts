import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { agree, type Shelf } from '../../apps/mobile/week/agree.ts'
import type { Dated } from '../../apps/mobile/week/days.ts'
import type { KeptWeek } from '../../packages/contracts/account.ts'

let mine: Dated = {}
let base: Dated = {}
const keepWeek = (week: Dated) => {
  mine = week
}
const shelf: Shelf = {
  mine: () => mine,
  keep: keepWeek,
  base: () => base,
  settle: (week) => {
    base = week
  },
}
const today = new Date(2026, 11, 28, 9)
const [MON, TUE] = ['2026-12-28', '2026-12-29']

/** The server's one week. `meanwhile` is what another device does just before a write arrives. */
function server(days: KeptWeek['days'] = {}) {
  const it = {
    week: { revision: 0, days } as KeptWeek,
    writes: 0,
    meanwhile: null as (() => void) | null,
    read: async () => structuredClone(it.week),
    async write(week: KeptWeek) {
      const other = it.meanwhile
      it.meanwhile = null
      other?.()
      if (week.revision !== it.week.revision) return null
      it.writes++
      it.week = { revision: week.revision + 1, days: structuredClone(week.days) }
      return it.week
    },
  }
  return it
}
beforeEach(() => {
  mine = {}
  base = {}
})

test('what a guest planned joins the week of the account', async () => {
  keepWeek({ [MON]: { dinner: 'adobo' } })
  const one = server({ [TUE]: { lunch: 'laing' } })
  assert.equal(await agree(one, shelf, today), true)
  const both = { [MON]: { dinner: 'adobo' }, [TUE]: { lunch: 'laing' } }
  assert.deepEqual([one.week.days, mine], [both, both])
})
test('nothing changed, nothing is written', async () => {
  const one = server({ [MON]: { dinner: 'adobo' } })
  await agree(one, shelf, today)
  await agree(one, shelf, today)
  assert.equal(one.writes, 0)
  assert.deepEqual(mine, { [MON]: { dinner: 'adobo' } })
})
test('a meal taken off on another device is gone here too, and one taken off here is gone there', async () => {
  const one = server({ [MON]: { dinner: 'adobo', lunch: 'laing' } })
  await agree(one, shelf, today)
  one.week = { revision: 1, days: { [MON]: { lunch: 'laing' } } }
  await agree(one, shelf, today)
  assert.deepEqual(mine, { [MON]: { lunch: 'laing' } })
  keepWeek({})
  await agree(one, shelf, today)
  assert.deepEqual(one.week.days, {})
})
test('two devices that write at the same time both keep their meal', async () => {
  const one = server()
  await agree(one, shelf, today)
  keepWeek({ [MON]: { dinner: 'adobo' } })
  one.meanwhile = () => {
    one.week = { revision: 7, days: { [TUE]: { lunch: 'laing' } } }
  }
  assert.equal(await agree(one, shelf, today), true)
  assert.deepEqual(one.week.days, { [MON]: { dinner: 'adobo' }, [TUE]: { lunch: 'laing' } })
})
test('a meal picked while the server was asked is not lost', async () => {
  keepWeek({ [MON]: { dinner: 'adobo' } })
  const one = server()
  one.meanwhile = () => keepWeek({ [MON]: { dinner: 'adobo', snack: 'halo' } })
  // Not settled: the next round carries it.
  assert.equal(await agree(one, shelf, today), false)
  assert.deepEqual(mine, { [MON]: { dinner: 'adobo', snack: 'halo' } })
  assert.equal(await agree(one, shelf, today), true)
  assert.deepEqual(one.week.days, { [MON]: { dinner: 'adobo', snack: 'halo' } })
})
