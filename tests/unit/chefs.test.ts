import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { chefLibrary, chefProfiles } from '../../tools/chefs.ts'

const FILE = 'content/chefs/chefs.json'
const photo = {
  src: '/a.webp',
  thumb: '/b.webp',
  width: 10,
  height: 10,
  title: 'A',
  author: 'B',
  license: 'CC0',
  licenseURL: null,
  source: 'https://commons.wikimedia.org/wiki/File:A.jpg',
  tone: '#302010',
}
test('chef profiles are unique, translated and link to a source', async () => {
  const profiles = chefProfiles.parse(JSON.parse(await readFile(FILE, 'utf8')))
  assert.equal(new Set(profiles.map((p) => p.id)).size, profiles.length)
  for (const { summary } of profiles) assert.equal(new Set(Object.values(summary)).size, 3)
})
test('a chef without a licensed portrait is left out', async () => {
  const shown = await chefLibrary(FILE, { ramsay: [photo], nobody: [photo] })
  assert.deepEqual(
    shown.map((chef) => chef.name),
    ['Gordon Ramsay'],
  )
})
test('a profile with an insecure source is refused', () => {
  const profile = {
    id: 'a',
    name: 'A',
    country: 'PH',
    city: 'Manila',
    cuisines: ['filipino'],
    summary: { en: 'a', fil: 'b', it: 'c' },
    source: 'http://example.com',
    focus: '50% 25%',
  }
  assert.equal(chefProfiles.safeParse([profile]).success, false)
})
