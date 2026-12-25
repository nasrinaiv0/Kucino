import assert from 'node:assert/strict'
import test from 'node:test'
import { channels } from '../../apps/mobile/shell/material.ts'

test('computed colours reach the iPhone app as four shares between 0 and 1', () => {
  assert.deepEqual(
    channels('color(srgb 0.984314 0.968627 0.94902 / 0.55)'),
    [0.984314, 0.968627, 0.94902, 0.55],
  )
  assert.deepEqual(channels('rgba(255, 51, 0, 0.5)'), [1, 0.2, 0, 0.5])
  assert.deepEqual(channels('rgb(0, 0, 0)'), [0, 0, 0, 1])
  assert.deepEqual(channels('color(srgb 1 1 1 / 5e-1)'), [1, 1, 1, 0.5])
})
