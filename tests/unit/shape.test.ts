import assert from 'node:assert/strict'
import { test } from 'node:test'
import { barsAt, isBars, type Maker, panesAt, readFold } from '../../apps/mobile/shell/shape.ts'

const at = (width: number, height: number, maker: Maker = 'other') => barsAt({ width, height, maker })

test('a phone has its tabs at the foot, and on its side a rail', () => {
  for (const maker of ['iphone', 'other'] as const) {
    assert.equal(at(393, 852, maker), 'foot')
    assert.equal(at(320, 568, maker), 'foot')
    assert.equal(at(852, 393, maker), 'rail')
  }
})
test('an iPhone Duo in Safari: closed and upright at the foot, open and wide at its right side', () => {
  assert.equal(at(382, 640, 'iphone'), 'foot')
  assert.equal(at(669, 867, 'iphone'), 'foot')
  assert.equal(at(951, 620, 'iphone'), 'right')
})
test('an iPad has them at the head, a narrow window of it at the foot', () => {
  assert.equal(at(834, 1194, 'ipad'), 'head')
  assert.equal(at(1376, 1032, 'ipad'), 'head')
  assert.equal(at(390, 1032, 'ipad'), 'foot')
})
test('an open foldable, an Android tablet and a desk have a rail', () => {
  assert.equal(at(673, 841), 'rail')
  assert.equal(at(800, 1280), 'rail')
  assert.equal(at(1440, 900), 'rail')
})
test('what the app around the page says goes before every guess', () => {
  assert.equal(barsAt({ width: 466, height: 678, maker: 'iphone', told: 'right' }), 'right')
  assert.equal(barsAt({ width: 475, height: 669, maker: 'iphone', told: 'left' }), 'left')
})
test('two panes need width and height, or a screen folded like a book', () => {
  assert.equal(panesAt(951, 669, null), 2)
  assert.equal(panesAt(1194, 834, null), 2)
  assert.equal(panesAt(834, 1194, null), 1)
  assert.equal(panesAt(852, 393, null), 1)
  assert.equal(panesAt(768, 884, { x: 384, y: 0, width: 0, height: 884 }), 2)
  assert.equal(panesAt(768, 884, { x: 0, y: 442, width: 768, height: 0 }), 1)
})
test('a bend is read as the app says it, and nothing else is', () => {
  assert.deepEqual(readFold('475,0,20.5,669'), { x: 475, y: 0, width: 20.5, height: 669 })
  for (const wrong of ['', '-', '1,2,3', '1,2,3,4,5', 'a,0,1,1', '0,0,0,0', '0,0,-4,9', '1e9,0,1,1'])
    assert.equal(readFold(wrong), null, wrong)
  assert.ok(isBars('right') && !isBars('bottom') && !isBars(''))
})
