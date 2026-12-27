import assert from 'node:assert/strict'
import test from 'node:test'
import { tierOf } from '../../apps/mobile/viewer/tier.ts'

const phone = { memory: undefined, cores: 4, saving: false, slow: false }
test('an iPhone, which always says four cores, gets the full model', () => {
  assert.equal(tierOf(phone), 'full')
})
test('a phone that stuttered, or that saves data, gets the light one', () => {
  assert.equal(tierOf({ ...phone, slow: true }), 'lite')
  assert.equal(tierOf({ ...phone, saving: true }), 'lite')
})
test('where memory is told, a small device gets the light one', () => {
  assert.equal(tierOf({ ...phone, memory: 4, cores: 8 }), 'lite')
  assert.equal(tierOf({ ...phone, memory: 8, cores: 4 }), 'lite')
  assert.equal(tierOf({ ...phone, memory: 8, cores: 8 }), 'full')
})
