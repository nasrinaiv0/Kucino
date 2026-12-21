import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PointerIntent, Transition } from '../../apps/mobile/viewer/motion.ts'
import { contains, layout, overlaps, plan, type Rect } from '../../apps/mobile/viewer/space.ts'

test('responsive measured pages leave non-overlapping space for every line, chrome and plate', () => {
  for (const [w, h] of [
    [320, 170],
    [390, 232],
    [430, 265],
    [834, 340],
    [1440, 270],
    [720, 97],
    [480, 90],
    [1024, 220],
  ] as const) {
    for (const font of [14, 20, 28]) {
      const labels = Array.from({ length: 17 }, (_, i) => 20 + i)
      const height = (width: number) =>
        Math.max(...labels.map((n) => Math.ceil((n * font * 0.49) / (width - 8)) * font * 1.28))
      const grid = plan(w, h, labels.length, height)
      const seen: number[] = []
      for (let page = 0; page < grid.pages; page++) {
        const { slots, plate, rails } = layout(grid, page)
        const boxes: Rect[] = [...rails, plate]
        for (const slot of slots) {
          seen.push(slot.index)
          boxes.push(slot.model)
          if (slot.label) {
            boxes.push(slot.label)
            assert(slot.label.h >= height(slot.label.w))
          } else
            assert.equal(
              grid.count,
              1,
              'only an explicit single-item inspection may move text to the detail list',
            )
          assert(slot.model.w >= 44 && slot.model.h >= 44)
        }
        for (const [i, box] of boxes.entries()) {
          assert(contains({ x: 0, y: 0, w, h }, box), JSON.stringify(box))
          for (const other of boxes.slice(i + 1))
            assert(!overlaps(box, other), JSON.stringify({ box, other, w, h }))
        }
      }
      assert.deepEqual(
        seen,
        labels.map((_, i) => i),
      )
    }
  }
})
test('a tall phone fits a pair, a tablet four and desktop at least six small bowls', () => {
  for (const [w, h, count] of [
    [390, 234, 2],
    [834, 314, 4],
    [1440, 270, 6],
  ] as const)
    assert(plan(w, h, 15, () => 62).count >= count)
})
test('intent rejects moved and multi-pointer ends, suppresses tap after cancellation', () => {
  const input = new PointerIntent()
  input.start(1, 10, 20, 0)
  input.move(1, 8, 20)
  assert(input.end(1, 10, 20, 100))
  input.start(1, 10, 20, 200)
  input.move(1, 45, 55)
  input.move(1, 10, 20)
  assert(!input.end(1, 10, 20, 450))
  input.start(1, 10, 20, 510)
  input.start(2, 50, 10, 530)
  assert(!input.end(1, 10, 20, 610))
  assert(!input.end(2, 50, 10, 675))
  input.start(7, 0, 0, 710)
  input.cancel()
  assert(!input.end(7, 0, 0, 820))
  input.start(1, 10, 20, 960)
  assert(!input.end(1, 10, 20, 2100))
})
test('continuous interruption, deterministic settling, reverse and reduced motion', () => {
  const t = new Transition()
  assert.equal(t.state, 'ASSEMBLED')
  t.target(true)
  assert.equal(t.state, 'DECONSTRUCTING')
  t.advance(519)
  const p = t.progress
  assert(p > 0 && p < 1)
  t.target(false)
  assert.equal(t.state, 'REASSEMBLING')
  assert.equal(t.progress, p)
  t.advance(220)
  assert(t.progress > 0 && t.progress < p)
  t.target(true)
  t.advance(1500)
  assert.equal(t.state, 'DECONSTRUCTED')
  assert.equal(t.progress, 1)
  t.target(false, true)
  assert.equal(t.state, 'ASSEMBLED')
  assert.equal(t.progress, 0)
  t.target(true, true)
  assert.equal(t.state, 'DECONSTRUCTED')
  for (let i = 0; i < 101; i++) {
    t.target(!!(i % 2))
    t.advance(12)
  }
  t.advance(1500)
  assert.equal(t.state, 'ASSEMBLED')
})
