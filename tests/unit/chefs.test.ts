import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { type Chef, chefAddress, readChefChoice, suits } from '../../apps/mobile/chefs/chefs.ts'
import { chefsOf, platesOf } from '../../apps/mobile/chefs/dishes.ts'
import type { Shelving } from '../../apps/mobile/explore/facets.ts'
import { chefLibrary, chefProfiles } from '../../tools/chefs.ts'
import { records } from '../../tools/menu.ts'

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
/** Every dish the build knows: with a recipe, or still to come. */
async function menu() {
  const recipes = (await readdir('content/recipes')).filter((file) => file.endsWith('.json'))
  const { known } = await records('content/menu')
  return [...recipes.map((file) => file.slice(0, -5)), ...Object.keys(known)]
}
const profile = {
  id: 'a',
  name: 'A',
  country: 'PH',
  city: 'Manila',
  cuisines: ['filipino'],
  summary: { en: 'a', fil: 'b', it: 'c' },
  source: 'https://example.com',
  focus: '50% 25%',
}
const from = 'https://example.com/recipe'

test('chef profiles are unique, translated and link to a source', async () => {
  const profiles = chefProfiles.parse(JSON.parse(await readFile(FILE, 'utf8')))
  assert.equal(new Set(profiles.map((p) => p.id)).size, profiles.length)
  for (const { summary } of profiles) assert.equal(new Set(Object.values(summary)).size, 3)
})
test('a chef without a licensed portrait is left out', async () => {
  const shown = await chefLibrary(FILE, { ramsay: [photo], nobody: [photo] }, await menu())
  assert.deepEqual(
    shown.map((chef) => chef.name),
    ['Gordon Ramsay'],
  )
})
test('a profile with an insecure source is refused', () => {
  assert.equal(chefProfiles.safeParse([profile]).success, true)
  const insecure = 'http://example.com'
  for (const change of [
    { source: insecure },
    { known: [{ name: 'Pie', source: insecure }] },
    { dishes: [{ dish: 'pie', source: insecure }] },
  ])
    assert.equal(chefProfiles.safeParse([{ ...profile, ...change }]).success, false)
})
test('a dish is named once, exists on the menu, and says where the claim comes from', async () => {
  const parse = (dishes: object[]) => chefProfiles.safeParse([{ ...profile, dishes }]).success
  assert.equal(parse([{ dish: 'pie', source: from }]), true)
  assert.equal(parse([{ dish: 'pie' }]), false)
  // What a search said about someone is not theirs to be shown.
  assert.equal(parse([{ dish: 'pie', source: from, says: 'x' }]), false)
  assert.equal(
    parse([
      { dish: 'pie', source: from },
      { dish: 'pie', source: `${from}/2` },
    ]),
    false,
  )
  const dishes = (await menu()).filter((dish) => dish !== 'aglio')
  // Checked for every chef, also for one without a portrait.
  await assert.rejects(chefLibrary(FILE, {}, dishes), /oliver.*aglio/)
})
test('the app gets the names, the dishes and nothing it does not show', async () => {
  const [oliver] = await chefLibrary(FILE, { oliver: [photo] }, await menu())
  assert.deepEqual(oliver?.dishes, ['aglio', 'pad_thai', 'butter_chicken', 'green_curry'])
  assert.deepEqual(Object.keys(oliver?.known[0] ?? {}), ['name', 'source'])
  // Nothing certain is known of this one, so nothing is said.
  const [martinez] = await chefLibrary(FILE, { martinez: [photo] }, await menu())
  assert.deepEqual([martinez?.known, martinez?.dishes], [[], []])
})

const shelf = (of?: string): Shelving => ({
  ...{ type: 'soup', main: ['pork'], served: 'hot', special: false, level: null, of },
})
const shelves = { stew: shelf(), stew_beef: shelf('stew'), pie: shelf() }
const chef = (id: string, country: string, dishes: string[]): Chef => ({
  ...{ id, name: id, country, city: 'X', cuisines: ['french'], summary: { en: '', fil: '', it: '' } },
  ...{ source: from, focus: '50% 25%', photo, known: [], dishes },
})
const [ann, bob, cy, di] = [
  chef('ann', 'FR', ['stew', 'laksa']),
  chef('bob', 'GB', ['laksa']),
  chef('cy', 'IT', []),
  chef('di', 'US', []),
]
test('a dish knows its chefs, whichever meat it is cooked with', () => {
  const names = (dish: string) => chefsOf(dish, [ann, bob, cy], shelves).map(({ id }) => id)
  assert.deepEqual(names('laksa'), ['ann', 'bob'])
  assert.deepEqual(names('stew'), ['ann'])
  assert.deepEqual(names('stew_beef'), ['ann'])
  assert.deepEqual(names('pie'), [])
})
test('a chef’s dishes are recipes where there is one, and coming dishes where there is not', () => {
  const card = (id: string, country: string) => ({ id, country })
  const soon = (id: string, ...country: string[]) => ({ id, country })
  const cards = [card('pie', 'IT'), card('stew_beef', 'PH')]
  const coming = [soon('laksa', 'MY'), soon('risotto', 'IT'), soon('duck', 'CN', 'IT')]
  const ids = (one: Chef, waiting = coming, most?: number) => {
    const { own, recipes, later } = platesOf(one, cards, waiting, { all: shelves, most })
    return [own, recipes.map(({ id }) => id), later.map(({ id }) => id)]
  }
  // The version on the menu stands in for its dish.
  assert.deepEqual(ids(ann), [true, ['stew_beef'], ['laksa']])
  // With no connection the coming dishes are not there, and nothing is put in their place.
  assert.deepEqual(ids(bob, []), [true, [], []])
  // Without dishes of their own, a chef's page shows a few of the country's.
  assert.deepEqual(ids(cy), [false, ['pie'], ['risotto', 'duck']])
  assert.deepEqual(ids(cy, coming, 2), [false, ['pie'], ['risotto']])
  assert.deepEqual(ids(di), [false, [], []])
})
test('chefs narrow by country and by cooking, and the choice survives the address', () => {
  const chef = { country: 'GB', cuisines: ['british', 'french'] } as const
  const none = readChefChoice('#/chefs')
  assert.equal(suits(chef, none), true)
  assert.equal(suits(chef, readChefChoice('#/chefs?country=GB,FR&cooking=french')), true)
  assert.equal(suits(chef, readChefChoice('#/chefs?country=FR')), false)
  assert.equal(suits(chef, readChefChoice('#/chefs?country=GB&cooking=japanese')), false)
  const hash = '#/chefs?country=GB&cooking=mediterranean,modern'
  assert.equal(chefAddress(readChefChoice(hash)), hash)
  assert.equal(chefAddress(readChefChoice('#/chefs?country=<b>&cooking=')), '#/chefs')
})
