import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  apart,
  type Box,
  fade,
  fitted,
  laid,
  line,
  listed,
  meet,
  shared,
  TILE,
  tilesOver,
} from '../../apps/mobile/shell/behind.ts'

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height })
const near = (found: readonly number[], wanted: readonly number[]) => {
  assert.equal(found.length, wanted.length)
  for (const [index, one] of found.entries())
    assert.ok(Math.abs(one - (wanted[index] ?? 0)) < 1e-6, `${found} is not ${wanted}`)
}

test('boxes that only touch do not meet, and share nothing', () => {
  const one = box(0, 0, 10, 10)
  assert.equal(meet(one, box(10, 0, 5, 5)), false)
  assert.equal(shared(one, box(10, 0, 5, 5)), null)
  assert.deepEqual(shared(one, box(6, -4, 20, 8)), box(6, 0, 4, 4))
  assert.equal(apart(one, box(0, 25, 10, 10)), 15)
  assert.equal(apart(one, box(3, 3, 1, 1)), 0)
})
test('an area is covered by whole tiles, also above and left of the page', () => {
  assert.deepEqual(tilesOver(box(10, 10, 20, 20)), [box(0, 0, TILE, TILE)])
  assert.equal(tilesOver(box(TILE - 1, TILE - 1, 2, 2)).length, 4)
  assert.deepEqual(tilesOver(box(0, -5, 4, 4)), [box(0, -TILE, TILE, TILE)])
  assert.equal(tilesOver(box(0, 0, TILE, TILE)).length, 1)
})
test('a picture lies where the page crops it', () => {
  const frame = box(100, 50, 200, 100)
  const natural = { width: 400, height: 400 }
  assert.deepEqual(fitted(frame, natural, 'cover', '50% 50%'), box(100, 0, 200, 200))
  assert.deepEqual(fitted(frame, natural, 'cover', '50% 0%'), box(100, 50, 200, 200))
  assert.deepEqual(fitted(frame, natural, 'contain', '100% 50%'), box(200, 50, 100, 100))
  assert.deepEqual(fitted(frame, natural, 'fill', '50% 50%'), frame)
  assert.deepEqual(fitted(frame, { width: 20, height: 10 }, 'scale-down', '0px 4px'), box(100, 54, 20, 10))
})
test('a background covers its box, or the part it is given', () => {
  const frame = box(0, 0, 200, 100)
  assert.deepEqual(laid(frame, 'auto', '0% 0%'), frame)
  assert.deepEqual(laid(frame, '50% 40px', '100% 50%'), box(100, 30, 100, 40))
})
test('a list of CSS is divided at its own commas only', () => {
  assert.deepEqual(listed('linear-gradient(red, blue), url("a,b")'.replace('"a,b"', 'a')), [
    'linear-gradient(red, blue)',
    'url(a)',
  ])
  assert.deepEqual(listed('rgba(0, 0, 0, 0.5)'), ['rgba(0, 0, 0, 0.5)'])
})
test('a gradient is read as the browser reports it', () => {
  const read = fade('linear-gradient(to right, rgb(255, 0, 0), rgba(0, 0, 0, 0) 40%)')
  assert.deepEqual(read, {
    turn: 90,
    stops: [
      { at: 0, colour: [1, 0, 0, 1] },
      // Clear, and red on the way there: a canvas would pass through black.
      { at: 0.4, colour: [1, 0, 0, 0] },
    ],
  })
  assert.equal(fade('linear-gradient(rgb(0, 0, 0), rgb(9, 9, 9))')?.turn, 180)
})
test('what cannot be drawn as it is gives nothing, and never a guess', () => {
  for (const css of [
    'none',
    'url(a.webp)',
    'radial-gradient(rgb(0, 0, 0), rgb(9, 9, 9))',
    'linear-gradient(rgb(0, 0, 0) 12px, rgb(9, 9, 9))',
    'linear-gradient(rgb(0, 0, 0) calc(100% - 24px), rgb(9, 9, 9))',
  ])
    assert.equal(fade(css), null, css)
})
test('the line of a gradient runs from side to side, or from corner to corner', () => {
  const frame = box(10, 20, 100, 60)
  near(line(frame, 180), [60, 20, 60, 80])
  near(line(frame, 90), [10, 50, 110, 50])
  near(line(box(0, 0, 100, 100), 45), [0, 100, 100, 0])
})
