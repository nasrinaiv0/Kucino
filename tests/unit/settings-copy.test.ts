import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type CopyParts, copyName, copyOf, copyText } from '../../apps/mobile/settings/copy.ts'

const made = new Date(Date.UTC(2026, 11, 28, 9, 30))
const parts: CopyParts = {
  kept: {
    'kucino-ui-lang': 'it',
    'kucino-diet': '{"eat":"halal","countries":["PH"]}',
    'kucino-food': '{"allergies":["milk"]}',
    'kucino-ui-meat': 'beef',
    'kucino-later-thing': 'x',
  },
  offline: {
    hearts: [{ recipeId: 'adobo', version: '1.0.0' }],
    plan: null,
    week: null,
    cooking: [],
    unsent: 2,
    recipes: ['detail.adobo.1.0.0.en.base'],
  },
  server: { number: 'n-1', hearts: [{ recipeId: 'adobo', version: '1.0.0' }], cooked: [], cooking: [] },
  made,
  release: 'Kucino 1.0.0 (40a6e25)',
}

test('the copy has a date, the app it came from, and the two places by name', () => {
  const copy = copyOf(parts)
  assert.deepEqual(Object.keys(copy), [
    'about',
    'made',
    'app',
    'onThisDevice',
    'onKucinosServer',
    'notInThisFile',
  ])
  assert.equal(copy.made, '2026-12-28T09:30:00.000Z')
  assert.equal(copy.app, 'Kucino 1.0.0 (40a6e25)')
  assert.equal(copyName(made), 'kucino-my-data-2026-12-28.json')
})
test('what is on the device is listed under names a person can read, as values and not as text', () => {
  const device: Record<string, unknown> = copyOf(parts).onThisDevice
  assert.deepEqual(device['How you eat and countries you love'], { eat: 'halal', countries: ['PH'] })
  assert.deepEqual(device['Allergies, foods left out and favourite foods'], { allergies: ['milk'] })
  assert.equal(device['Meat in pork dishes'], 'beef')
  assert.equal(device.Language, 'it')
  // No storage name is left for the person to puzzle over.
  assert.deepEqual(
    Object.keys(device).filter((name) => name.startsWith('kucino-')),
    ['kucino-later-thing'],
  )
})
test('something kept under a name this list does not know yet is still in the copy', () => {
  const device: Record<string, unknown> = copyOf(parts).onThisDevice
  assert.equal(device['kucino-later-thing'], 'x')
})
test('the offline copy is in it, and says so plainly where there is none', () => {
  const device: Record<string, unknown> = copyOf(parts).onThisDevice
  assert.deepEqual(device['Kept for use without a connection'], {
    'Dishes you love': [{ recipeId: 'adobo', version: '1.0.0' }],
    'Last plan': null,
    'Last week plan': null,
    'Cooking in progress': [],
    'Cooking steps not sent yet': 2,
    'Recipes opened': ['detail.adobo.1.0.0.en.base'],
  })
  const none: Record<string, unknown> = copyOf({ ...parts, offline: null }).onThisDevice
  assert.equal(none['Kept for use without a connection'], 'Nothing')
})
test('what the server returned is in it under its random number', () => {
  assert.deepEqual(copyOf(parts).onKucinosServer, {
    'Your random number': 'n-1',
    'Dishes you love': [{ recipeId: 'adobo', version: '1.0.0' }],
    'Dishes you cooked': [],
    'Cooking in progress': [],
  })
})
test('a server that could not be reached is said, and never shown as holding nothing', () => {
  const copy = copyOf({ ...parts, server: null })
  assert.equal(typeof copy.onKucinosServer, 'string')
  assert.match(String(copy.onKucinosServer), /could not be reached/)
})
test('the file is JSON that reads back as the same copy, and says what it leaves out', () => {
  assert.deepEqual(JSON.parse(copyText(parts)), copyOf(parts))
  assert.ok(copyOf(parts).notInThisFile.some((line) => line.includes('cookie')))
  // Indented, so a person can read it as it is.
  assert.ok(copyText(parts).includes('\n  "made"'))
})
