import assert from 'node:assert/strict'
import { test } from 'node:test'
import { saving, strain } from '../../apps/mobile/shell/strain.ts'

const run = (judge: ReturnType<typeof strain>, frames: number, gap: number, spent = 1, from = 1000) => {
  let step = 0
  for (let i = 0; i < frames; i++) step = judge(from + i * gap, true, spent) ?? step
  return step
}
test('a phone that keeps up keeps all of its glass', () => {
  assert.equal(run(strain(), 400, 16.7), 0)
})
test('one that does not gives way in two steps, each after 40 moving frames', () => {
  const judge = strain()
  assert.equal(run(judge, 40, 50), 0)
  assert.equal(judge(1000 + 40 * 50, true, 1), 1)
  assert.equal(run(judge, 45, 50, 1, 1000 + 41 * 50), 2)
})
test('one step is enough where the frames come in time after it, and it is not taken back', () => {
  const judge = strain()
  assert.equal(run(judge, 41, 50), 1)
  assert.equal(run(judge, 300, 16.7, 1, 5000), 1)
})
test('glass that takes too long for what it is gives way as well, and a pause is no late frame', () => {
  assert.equal(run(strain(), 41, 16.7, 6), 1)
  const judge = strain()
  for (let i = 0; i < 100; i++) assert.equal(judge(i * 400, i % 2 === 0, 1), null)
})
test('a phone that saves power is told by its quickest frames', () => {
  assert.ok(saving([33.3, 33.4, 33.3, 66, 33.3, 33.4, 33.3, 33.3, 40, 33.3]))
  assert.ok(!saving([16.7, 50, 16.6, 33.3, 16.7, 16.7, 60, 16.7, 16.6, 16.7]))
  assert.ok(!saving([]))
})
