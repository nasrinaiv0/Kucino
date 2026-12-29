import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { APPLE_TERMS } from '../../packages/domain/legal.ts'
import { check, FIELDS, type Field, fieldOf, problems } from '../../tools/store.ts'

const at = (file: string): Field => {
  const found = FIELDS.find((one) => one.file === file)
  if (!found) throw new Error(`No field ${file}`)
  return found
}
const root = new URL('../../', import.meta.url)
const listing = new URL('store/listing/', root)
const read = (file: string) => readFileSync(new URL(file, listing), 'utf8')
/** What is wrong with a text of the repository after one thing in it was changed. */
function after(file: string, from: string | RegExp, to: string) {
  const text = read(file)
  const changed = text.replace(from, to)
  assert.notEqual(changed, text, `${file}: nothing to change`)
  return problems(at(file), changed)
}
const DESCRIPTIONS = ['app-store/description.txt', 'app-store/plans/description.txt'] as const
const FULL = ['google-play/full-description.txt', 'google-play/plans/full-description.txt'] as const

test('the store texts in the repository are within every limit', () => {
  assert.deepEqual(check(listing, new URL('content/chefs/chefs.json', root)), [])
})
test('a text may be as long as the store takes and no longer', () => {
  const subtitle = at('app-store/subtitle.txt')
  assert.deepEqual(problems(subtitle, `${'a'.repeat(30)}\n`), [])
  assert.equal(problems(subtitle, `${'a'.repeat(31)}\n`).length, 1)
  assert.equal(problems(at('google-play/short-description.txt'), `${'a'.repeat(81)}\n`).length, 1)
  assert.equal(problems(at('google-play/whats-new.txt'), `${'a'.repeat(501)}\n`).length, 1)
  assert.equal(problems(subtitle, '\n').length, 1)
  assert.equal(problems(subtitle, 'No line break').length, 1)
})
test('Apple texts name no other phone platform, the reviewer notes included', () => {
  for (const file of [
    'app-store/subtitle.txt',
    'app-store/review-notes.txt',
    'app-store/plans/review-notes.txt',
  ])
    assert.equal(problems(at(file), 'Also on Android.\n').length, 1, file)
  assert.deepEqual(problems(at('google-play/short-description.txt'), 'For Android.\n'), [])
})
test('no chef sells the app, and nothing is promised that Kucino does not do', () => {
  const words = at('app-store/promotional-text.txt')
  assert.equal(problems(words, 'Cook like Maria Reyes.\n', ['Maria Reyes']).length, 1)
  for (const text of ['Go Premium.', 'Sign in to save.', 'Certified halal.', 'An AI chef.', 'AI-made plans.'])
    assert.equal(problems(words, `${text}\n`).length, 1, text)
  assert.deepEqual(problems(words, 'Many pictures are made with AI.\n'), [])
  // The reviewer has to be told what "AI Plan" is.
  assert.deepEqual(
    problems(at('app-store/review-notes.txt'), 'The tab named "AI Plan" uses fixed rules.\n'),
    [],
  )
})
test('Google is told that Kucino is not a medical device', () => {
  for (const file of FULL) assert.equal(after(file, 'not a medical device', 'no device').length, 1, file)
})
test('every App Store description links to the terms, the policy and Apple’s agreement', () => {
  // Apple refuses an app that sells plans without the last of these (rule 3.1.2, December 2026).
  assert.equal(APPLE_TERMS, 'https://www.apple.com/legal/internet-services/itunes/appstore/dev/stdeula/')
  for (const file of DESCRIPTIONS) {
    assert.ok(read(file).includes(`\nTerms of Use (EULA): ${APPLE_TERMS}\n`), file)
    assert.equal(after(file, /Terms of Use \(EULA\).*\n/, '').length, 1, file)
    assert.equal(after(file, APPLE_TERMS, 'https://www.apple.com/legal/').length, 1, file)
    assert.equal(after(file, 'https://kucino.nasrinai.com/terms', 'on our site').length, 1, file)
    assert.equal(after(file, 'https://kucino.nasrinai.com/privacy', 'on our site').length, 1, file)
  }
  for (const file of FULL) {
    assert.equal(after(file, 'https://kucino.nasrinai.com/privacy', 'on our site').length, 1, file)
    // Apple's agreement says nothing about an app from Google Play.
    assert.equal(after(file, /\nTerms: /, `\nEULA: ${APPLE_TERMS}\nTerms: `).length, 1, file)
  }
})
test('a description in another language keeps to the same rules, and a stray file is reported', () => {
  assert.deepEqual(fieldOf('app-store/it/description.txt'), {
    ...at('app-store/description.txt'),
    file: 'app-store/it/description.txt',
  })
  const italian = fieldOf('app-store/it/plans/description.txt')
  assert.ok(italian)
  const said = problems(italian, 'Ricette.\n').join('\n')
  assert.match(said, /Terms of Use \(EULA\)/)
  assert.match(said, /sells plans without/)
  assert.equal(fieldOf('app-store/old-description.txt'), null)
})
test('a listing that sells plans never says that there is nothing to buy', () => {
  for (const file of ['app-store/plans/description.txt', 'google-play/plans/full-description.txt'])
    for (const words of ['Nothing to buy.', 'No subscriptions.', 'Always free.', 'Kucino sells nothing.'])
      assert.equal(after(file, 'See what is really in a dish.', words).length, 1, `${file}: ${words}`)
  assert.equal(problems(at('app-store/plans/review-notes.txt'), 'Nothing is sold.\n').length, 1)
  // And the one of today sells nothing.
  for (const file of [DESCRIPTIONS[0], FULL[0]])
    assert.equal(after(file, 'Nothing to buy.', 'Kucino Premium is here.').length, 1, file)
})
test('a listing that sells plans names each plan, its length, that it renews and how it ends', () => {
  for (const file of ['app-store/plans/description.txt', 'google-play/plans/full-description.txt'])
    for (const word of [
      'Kucino Premium Monthly',
      '1 month',
      'Kucino Premium Yearly',
      '1 year',
      /renews/g,
      /ancel/g,
    ])
      assert.equal(after(file, word, 'x').length, 1, `${file}: ${word}`)
})
test('no store text names a price: only the store knows it', () => {
  for (const { file } of FIELDS) {
    if (file.endsWith('keywords.txt')) continue
    for (const price of ['$4', '₱ 199', '3 €', 'PHP 199', '5 dollars', '99 cents'])
      assert.match(problems(at(file), `Only ${price}.\n`).join('\n'), /names a price/, `${file}: ${price}`)
  }
})
test('keywords are plain words between commas', () => {
  const keywords = at('app-store/keywords.txt')
  assert.deepEqual(problems(keywords, 'recipe,meal\n'), [])
  for (const text of ['recipe, meal', 'recipe,recipe', 'Recipe,meal', 'recipe,,meal'])
    assert.equal(problems(keywords, `${text}\n`).length, 1, text)
})
