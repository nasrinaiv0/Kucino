import assert from 'node:assert/strict'
import test from 'node:test'
import { closest, formatTag, search, TONGUES, tongueFor, WRITTEN } from '../../apps/mobile/shell/tongues.ts'

/** Apple's App Store localisations (50), as App Store Connect names them. */
const APPLE =
  'ar bn ca zh-Hans zh-Hant hr cs da nl en-AU en-CA en-GB en-US fi fr fr-CA de el gu he hi hu id it ja kn ko ms ml mr no or pl pt-BR pt-PT pa ro ru sk sl es-MX es-ES sv ta te th tr uk ur vi'
/** Google Play's listing languages, as fastlane's supply keeps them, plus later additions. */
const GOOGLE =
  'af am ar az-AZ be bg bn-BD ca cs-CZ da-DK de-DE el-GR en-AU en-CA en-GB en-IN en-SG en-US en-ZA es-419 es-ES es-US et eu-ES fa fi-FI fil fr-CA fr-FR gl-ES hi-IN hr hu-HU hy-AM id is-IS it-IT iw-IL ja-JP ka-GE km-KH kn-IN ko-KR ky-KG lo-LA lt lv mk-MK ml-IN mn-MN mr-IN ms ms-MY my-MM ne-NP nl-NL no-NO pl-PL pt-BR pt-PT rm ro ru-RU si-LK sk sl sr sv-SE sw ta-IN te-IN th tr-TR uk vi zh-CN zh-HK zh-TW zu gu kk pa sq ur fa-AE fa-AF fa-IR'

test('every App Store and Google Play language has a language in the app', () => {
  assert.equal(APPLE.split(' ').length, 50)
  for (const tag of [...APPLE.split(' '), ...GOOGLE.split(' ')]) assert.ok(tongueFor(tag), tag)
  // And nothing is in the list that neither store has.
  const used = new Set([...APPLE.split(' '), ...GOOGLE.split(' ')].map((tag) => tongueFor(tag)?.tag))
  assert.deepEqual(
    TONGUES.filter(({ tag }) => !used.has(tag)),
    [],
  )
})
test('each language is listed once, with its own name', () => {
  assert.equal(new Set(TONGUES.map(({ tag }) => tag)).size, TONGUES.length)
  assert.equal(new Set(TONGUES.map(({ own }) => own)).size, TONGUES.length)
  for (const { tag, own, english } of TONGUES) {
    assert.ok(own.trim() && english.trim(), tag)
    assert.doesNotThrow(() => new Intl.NumberFormat(tag), tag)
  }
  assert.deepEqual(
    TONGUES.slice(0, 3).map(({ tag }) => tag),
    WRITTEN,
  )
  assert.deepEqual(
    TONGUES.filter(({ rtl }) => rtl).map(({ tag }) => tag),
    ['ar', 'he', 'fa', 'ur'],
  )
})
test('a device language finds its closest language', () => {
  assert.equal(closest(['zh-TW']).tag, 'zh-Hant')
  assert.equal(closest(['zh-Hant-HK']).tag, 'zh-Hant')
  assert.equal(closest(['zh']).tag, 'zh-Hans')
  assert.equal(closest(['zh-SG']).tag, 'zh-Hans')
  assert.equal(closest(['pt']).tag, 'pt-BR')
  assert.equal(closest(['pt-AO']).tag, 'pt-PT')
  assert.equal(closest(['iw-IL']).tag, 'he')
  assert.equal(closest(['tl-PH']).tag, 'fil')
  assert.equal(closest(['no']).tag, 'nb')
  assert.equal(closest(['es_419']).tag, 'es')
  assert.equal(closest(['en-AU']).tag, 'en')
  // The first language the app has wins; one it does not have is passed over.
  assert.equal(closest(['cy-GB', 'fr-CA', 'en']).tag, 'fr')
  assert.equal(closest(['', 'xx']).tag, 'en')
  assert.equal(closest([]).tag, 'en')
})
test('numbers follow the device where it is set to the same language', () => {
  const french = closest(['fr'])
  assert.equal(formatTag(french, ['fr-CA', 'en-CA']), 'fr-CA')
  assert.equal(formatTag(french, ['en-CA']), 'fr')
  assert.equal(formatTag(closest(['zh-TW']), ['zh-Hant-HK']), 'zh-Hant-HK')
})
test('a language is found by its own name, its English name or its tag', () => {
  assert.deepEqual(
    search('deu').map(({ tag }) => tag),
    ['de'],
  )
  assert.deepEqual(
    search('german').map(({ tag }) => tag),
    ['de'],
  )
  assert.deepEqual(
    search('Espanol').map(({ tag }) => tag),
    ['es'],
  )
  assert.deepEqual(
    search('日本').map(({ tag }) => tag),
    ['ja'],
  )
  assert.ok(search('portug').length === 2)
  assert.equal(search('  ').length, TONGUES.length)
  assert.deepEqual(search('klingon'), [])
})
