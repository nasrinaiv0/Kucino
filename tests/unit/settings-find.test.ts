import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fold, found, matches, stem, wordsOf } from '../../apps/mobile/settings/find.ts'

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
test('a row is found by its everyday words, which are no part of its name', () => {
  const data = {
    name: 'Your data',
    about: 'What Kucino keeps about you, a copy of it, and erasing it',
    group: 'Privacy',
    words: 'erase delete remove account download backup',
  }
  for (const typed of ['erase', 'delete', 'Delete account', 'backup', 'download']) {
    assert.deepEqual(
      found(typed, [...rows, data]).map(({ name }) => name),
      ['Your data'],
      typed,
    )
  }
  // Without the list the same row is not found by them.
  assert.deepEqual(found('backup', [{ ...data, words: '' }]), [])
})
test('small words that name no setting are passed over, unless nothing else was typed', () => {
  assert.deepEqual(wordsOf('Dark mode'), ['dark'])
  assert.deepEqual(wordsOf('my data'), ['data'])
  assert.deepEqual(wordsOf('mode'), ['mode'])
  assert.deepEqual(names('dark mode'), ['Appearance'])
})
test('a word is found with or without its plural, and from its first letters', () => {
  assert.equal(stem('allergies'), 'allergy')
  assert.equal(stem('countries'), 'country')
  assert.equal(stem('nuts'), 'nut')
  assert.equal(stem('licences'), 'licenc')
  // Short words and words that end in a double s are left alone.
  assert.equal(stem('gas'), 'gas')
  assert.equal(stem('glass'), 'glass')
  assert.ok(matches('allergy', ['Allergies']))
  assert.ok(matches('colours', ['Theme, light or dark, and colour']))
  assert.ok(matches('peanuts', ['peanut']))
  // The start of a word, never its middle or end alone once the plural is gone.
  assert.ok(matches('eras', ['erasing']))
  assert.ok(!matches('rasing', ['erase']))
})
test('an everyday word is found by its start only, so a short word does not find a language by its middle', () => {
  const rows = [
    { name: 'Wika', about: '', group: '', words: 'Romanian Estonian Deutsch' },
    { name: 'Mga allergy', about: '', group: '', words: 'mani gatas' },
  ]
  assert.deepEqual(
    found('mani', rows).map(({ name }) => name),
    ['Mga allergy'],
  )
  assert.deepEqual(
    found('deut', rows).map(({ name }) => name),
    ['Wika'],
  )
  // What a person can read on the row is still found by any part of it.
  assert.ok(matches('lerg', ['Mga allergy']))
  assert.ok(!matches('toni', ['Wika'], 'Estonian'))
  // A word typed with a hyphen is found by its parts.
  assert.ok(matches('E-Mail', ['Hilfe'], 'E-Mail Post'))
  assert.ok(matches('i-download', ['Ang datos mo'], 'burahin i-download'))
  assert.ok(!matches('e-mail', ['Hilfe'], 'Post'))
})
