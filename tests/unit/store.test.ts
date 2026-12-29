import assert from 'node:assert/strict'
import test from 'node:test'
import { check, FIELDS, type Field, problems } from '../../tools/store.ts'

const at = (file: string): Field => {
  const found = FIELDS.find((one) => one.file === file)
  if (!found) throw new Error(`No field ${file}`)
  return found
}
const root = new URL('../../', import.meta.url)

test('the store texts in the repository are within every limit', () => {
  assert.deepEqual(check(new URL('store/listing/', root), new URL('content/chefs/chefs.json', root)), [])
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
  for (const file of ['app-store/description.txt', 'app-store/review-notes.txt'])
    assert.equal(problems(at(file), 'Also on Android.\n').length, 1, file)
  assert.deepEqual(
    problems(
      at('google-play/full-description.txt'),
      'For Android. not a medical device healthcare professional\n',
    ),
    [],
  )
})
test('no chef sells the app, and nothing is promised that Kucino does not do', () => {
  const description = at('app-store/description.txt')
  assert.equal(problems(description, 'Cook like Maria Reyes.\n', ['Maria Reyes']).length, 1)
  for (const text of ['Go Premium.', 'Sign in to save.', 'Certified halal.', 'An AI chef.', 'AI-made plans.'])
    assert.equal(problems(description, `${text}\n`).length, 1, text)
  assert.deepEqual(problems(description, 'Many pictures are made with AI.\n'), [])
  // The reviewer has to be told what "AI Plan" is.
  assert.deepEqual(
    problems(at('app-store/review-notes.txt'), 'The tab named "AI Plan" uses fixed rules.\n'),
    [],
  )
})
test('Google is told that Kucino is not a medical device', () => {
  assert.equal(problems(at('google-play/full-description.txt'), 'Recipes.\n').length, 2)
})
test('keywords are plain words between commas', () => {
  const keywords = at('app-store/keywords.txt')
  assert.deepEqual(problems(keywords, 'recipe,meal\n'), [])
  for (const text of ['recipe, meal', 'recipe,recipe', 'Recipe,meal', 'recipe,,meal'])
    assert.equal(problems(keywords, `${text}\n`).length, 1, text)
})
