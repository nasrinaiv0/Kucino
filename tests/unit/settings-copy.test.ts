import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type CopyParts, copyName, copyOf, copyText } from '../../apps/mobile/settings/copy.ts'
import { copyPage, copyParts, copyPlain, EXACT } from '../../apps/mobile/settings/readable.ts'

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
  // A page that opens by a tap, not a file of brackets.
  assert.equal(copyName(made), 'kucino-my-data-2026-12-28.html')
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

const DISHES: Record<string, string> = { adobo: 'Chicken Adobo', tinola: 'Chicken Tinola' }
const named = (id: string) => DISHES[id] ?? id
const full: CopyParts = {
  ...parts,
  kept: {
    ...parts.kept,
    'kucino-diet': '{"eat":"halal","countries":["PH","IT"]}',
    'kucino-food': '{"allergies":["milk","tree_nut"]}',
    'kucino-loved': JSON.stringify({ items: { adobo: { on: true, at: made.getTime(), version: '1.0.0' } } }),
    'kucino-week': JSON.stringify({ '2026-12-29': { dinner: 'tinola' } }),
  },
  server: {
    number: 'n-1',
    hearts: [{ recipeId: 'adobo', version: '1.0.0' }],
    cooked: [{ recipeId: 'tinola', version: '1.0.0', completedAt: 1 }],
    cooking: [{ snapshot: { recipe: { id: 'adobo', version: '1.0.0' } } }],
  },
}
const lines = (title: string) => copyParts(full, named).find((part) => part.title === title)?.lines

test('the copy reads like a page: answers in words and dishes by their names, not by codes', () => {
  assert.deepEqual(lines('How you eat'), ['Halal'])
  assert.deepEqual(lines('Allergies'), ['milk', 'tree nut'])
  assert.deepEqual(lines('Countries you love'), ['Philippines', 'Italy'])
  assert.deepEqual(lines('Planner'), ['2026-12-29, dinner: Chicken Tinola'])
  assert.deepEqual(lines('On Kucino’s server'), [
    'Your random number: n-1',
    'Dishes you love: Chicken Adobo',
    'Dishes you cooked: Chicken Tinola',
    'Cooking in progress: Chicken Adobo',
  ])
  // Nothing answered is said in words too, never left out.
  const none = copyParts({ ...parts, kept: {}, server: null }, named)
  assert.deepEqual(none.find(({ title }) => title === 'How you eat')?.lines, ['Not answered'])
  assert.deepEqual(none.find(({ title }) => title === 'Allergies')?.lines, ['None chosen'])
  assert.match(
    none.find(({ title }) => title === 'On Kucino’s server')?.lines[0] ?? '',
    /could not be reached/,
  )
})
test('the page is one file that opens by itself, with the exact data at its end', () => {
  const page = copyPage(full, named)
  assert.ok(page.startsWith('<!doctype html>'))
  assert.ok(page.includes('<h1>Your Kucino data</h1>'))
  assert.ok(page.includes('<li>Chicken Adobo</li>'))
  // It asks nothing of the network: no script, no picture, no link to load.
  assert.doesNotMatch(page, /<script|<img|<link|src=|href=/)
  const exact = /<pre id="exact">([\s\S]*)<\/pre>/.exec(page)?.[1] ?? ''
  const plain = exact
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
  assert.deepEqual(JSON.parse(plain), copyOf(full))
  assert.ok(page.indexOf(EXACT) > page.indexOf('Dishes you love'))
})
test('what a person wrote cannot become part of the page', () => {
  const sly = copyPage({ ...full, kept: { 'kucino-later-thing': '<script>alert(1)</script>' } }, named)
  assert.ok(!sly.includes('<script>'))
  assert.ok(sly.includes('&lt;script&gt;'))
})
test('the same as plain text, for a device that can only show it', () => {
  const text = copyPlain(full, named)
  assert.ok(text.startsWith('Your Kucino data\n\nMade on 28 December 2026 with Kucino 1.0.0 (40a6e25).'))
  assert.ok(text.includes('How you eat\n- Halal'))
  assert.ok(!text.includes('<'))
  assert.deepEqual(JSON.parse(text.slice(text.indexOf(EXACT) + EXACT.length)), copyOf(full))
})
