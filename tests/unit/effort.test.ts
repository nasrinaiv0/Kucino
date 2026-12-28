import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Effort } from '../../apps/mobile/viewer/effort.ts'

const see = (effort: Effort, ms: number, times: number) => {
  for (let i = 0; i < times; i++) effort.seen(ms)
}
test('a phone that keeps up draws the moving dish as sharp as the resting one', () => {
  const effort = new Effort()
  see(effort, 16, 500)
  assert.equal(effort.share, 1)
})
test('one late frame is an accident, three in a row are not', () => {
  const effort = new Effort()
  for (let i = 0; i < 20; i++) {
    see(effort, 400, 1)
    see(effort, 16, 5)
  }
  assert.equal(effort.share, 1)
  see(effort, 30, 3)
  assert.ok(effort.share < 1)
})
test('a phone that is far behind gets there at once, however late its frames are', () => {
  const effort = new Effort()
  see(effort, 450, 3)
  const least = effort.share
  see(effort, 450, 30)
  assert.equal(effort.share, least)
  assert.ok(least > 0.5)
})
test('a step up that did not hold is tried again later each time', () => {
  const effort = new Effort()
  see(effort, 30, 3)
  const climb = () => {
    const from = effort.share
    let frames = 0
    while (effort.share === from && frames < 10_000) {
      effort.seen(16)
      frames++
    }
    see(effort, 30, 3)
    return frames
  }
  const [first, second, third] = [climb(), climb(), climb()]
  assert.ok(second > first && third > second, `${first} ${second} ${third}`)
})
