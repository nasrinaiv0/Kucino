import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fold, found, matches, wordsOf } from '../../apps/mobile/settings/find.ts'

const rows = [
  { name: 'How you eat', about: 'Anything, vegetarian or halal', group: 'Food' },
  { name: 'Allergies', about: 'The foods Kucino warns you about', group: 'Food' },
  { name: 'Appearance', about: 'Theme, light or dark, and colour', group: 'Look' },
  { name: 'Lingua', about: 'La lingua in cui Kucino ti parla', group: 'Aspetto' },
  { name: 'Versione', about: 'La versione e la build di questa app', group: 'Informazioni' },
]
const names = (query: string) => found(query, rows).map(({ name }) => name)

test('an empty search, or one of spaces only, keeps every row', () => {
  assert.equal(found('', rows).length, rows.length)
  assert.equal(found('   ', rows).length, rows.length)
  assert.deepEqual(wordsOf('  '), [])
})
test('a row is found by its name, by what it does and by the heading of its group', () => {
  assert.deepEqual(names('allerg'), ['Allergies'])
  assert.deepEqual(names('halal'), ['How you eat'])
  assert.deepEqual(names('dark'), ['Appearance'])
  assert.deepEqual(names('food'), ['How you eat', 'Allergies'])
})
test('capitals and accents do not matter, in the search or in the row', () => {
  assert.deepEqual(names('ALLERGIES'), ['Allergies'])
  assert.deepEqual(names('élingua'), [])
  assert.deepEqual(names('LÍNGUA'), ['Lingua'])
  assert.ok(matches('cafe', ['Café']))
  assert.ok(matches('Çà', ['ca va']))
  assert.equal(fold('Ünïcödé'), 'unicode')
  // The marks over Arabic letters are passed over too.
  assert.ok(matches('اللغة', ['اللُّغَة']))
})
test('every typed word must be there, in any order, and may sit in different texts', () => {
  assert.deepEqual(names('eat how'), ['How you eat'])
  assert.deepEqual(names('look colour'), ['Appearance'])
  assert.deepEqual(names('look allergies'), [])
})
test('nothing fits a word that stands nowhere', () => {
  assert.deepEqual(names('zzz'), [])
})
