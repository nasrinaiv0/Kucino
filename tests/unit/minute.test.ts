import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Minute } from '../../apps/api/minute.ts'

test('the counts begin again with the minute, and with too many names to remember', () => {
  let now = Date.UTC(2026, 11, 29)
  const minute = new Minute(() => now)
  assert.deepEqual([minute.add('a'), minute.add('a'), minute.so('a'), minute.so('b')], [1, 2, 2, 0])
  now += 60_000
  assert.equal(minute.so('a'), 0)
  // Within one minute: the memory has an end, whatever is sent from however many addresses.
  minute.add('a')
  for (let n = 0; n < 99_998; n++) minute.add(`n${n}`)
  assert.equal(minute.so('a'), 1)
  minute.add('one more')
  assert.equal(minute.so('a'), 0)
})
