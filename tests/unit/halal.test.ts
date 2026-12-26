import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { valuesOf } from '../../apps/mobile/explore/facets.ts'
import { type Halal, halalOf } from '../../packages/domain/halal.ts'
import { shelfLibrary } from '../../tools/shelves.ts'

const known: Record<string, Halal> = {
  rice: 'fine',
  chicken: 'certified',
  soy: 'label',
  shrimp: 'differs',
  pork: 'never',
}
const ids = (await readdir('content/recipes')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
const shelves = await shelfLibrary('content/shelves.json', 'content/recipes', ids)

test('a dish that can be cooked halal says what is left to check', () => {
  assert.deepEqual(halalOf(['rice', 'chicken', 'soy', 'shrimp', 'soy'], known), {
    certified: ['chicken'],
    label: ['soy'],
    differs: ['shrimp'],
  })
})
test('pork, an ingredient nobody has looked at, or no ingredients at all leaves a dish unmarked', () => {
  assert.equal(halalOf(['rice', 'pork'], known), null)
  assert.equal(halalOf(['rice', 'sherry'], known), null)
  assert.equal(halalOf([], known), null)
})
test('every published dish without pork has the mark, and no dish with pork does', () => {
  for (const [id, shelf] of Object.entries(shelves))
    assert.equal(!!shelf.halal, !shelf.main.includes('pork'), `${id} is marked wrongly`)
  assert.equal(shelves.sinigang?.halal, null)
  assert.deepEqual(shelves.sinigang_beef?.halal?.certified, ['beef'])
})
test('all meat in a marked dish has to be bought certified', async () => {
  for (const [id, { halal }] of Object.entries(shelves)) {
    const text = await readFile(`content/recipes/${id}.json`, 'utf8')
    const meat = /"ingredientId": "(beef|chicken|lamb|oxtail|poached_chicken|stock)"/g
    for (const [, one = ''] of text.matchAll(meat))
      if (halal) assert.ok(halal.certified.includes(one), `${one} in ${id}`)
  }
})
test('a new ingredient stops the build until someone has looked at it', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'kucino-halal-'))
  const file = join(folder, 'halal.json')
  const { garlic, ...rest } = JSON.parse(await readFile('content/halal.json', 'utf8'))
  assert.equal(garlic, 'fine')
  await writeFile(file, JSON.stringify(rest))
  const build = shelfLibrary('content/shelves.json', 'content/recipes', ids, 'content/meals.json', file)
  await assert.rejects(build, /garlic of/)
  await rm(folder, { recursive: true })
})
test('the filter finds marked dishes only', () => {
  const here = (id: string) => valuesOf({ id, country: 'PH' }, shelves).diet
  assert.deepEqual([here('adobo'), here('sinigang'), here('sinigang_lamb')], [['halal'], [], ['halal']])
})
