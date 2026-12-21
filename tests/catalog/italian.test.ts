import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Recipe } from '../../packages/contracts/recipe.ts'

const dir = new URL('../../content/recipes/', import.meta.url)
const recipes: Recipe[] = readdirSync(dir)
  .filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Recipe)

function dictionary(): Record<string, string> {
  return JSON.parse(readFileSync(new URL('../locales/it.json', dir), 'utf8')) as Record<string, string>
}

// Walk through nested fields as well as arrays, including newly added localized content.
function collectEnglish(value: unknown, strings: Set<string>) {
  if (!value || typeof value !== 'object') return
  if ('en' in value && 'fil' in value) {
    assert.ok(typeof value.en === 'string')
    strings.add(value.en)
    return
  }
  for (const item of Object.values(value)) collectEnglish(item, strings)
}

test('the Italian dictionary covers every recipe string without stale entries or missing translations', () => {
  const it = dictionary()
  const expected = new Set<string>()
  collectEnglish(recipes, expected)
  assert.deepEqual(new Set(Object.keys(it)), expected)
  for (const [source, translation] of Object.entries(it)) {
    assert.equal(typeof translation, 'string')
    assert.equal(translation, translation.trim())
    assert.ok(translation.length > 0 && translation.length <= 1200)
    assert.doesNotMatch(translation, /[\p{Cc}\p{Cf}<>]/u)
    if (source === translation) {
      assert.ok(
        [
          'Sinigang',
          'Pancit Bihon',
          'Kare-Kare',
          'Halo-Halo',
          'Wok',
          'Calamansi',
          'Nata de coco',
          'Kaong',
          'Leche flan',
          'Pinipig',
          'Spaghetti aglio, olio e peperoncino',
          'Spaghetti',
        ].includes(source),
        source,
      )
    }
  }
})

test('Italian instructions preserve quantities, ranges, cut sizes, times and temperature scales', () => {
  const numbers = /[0-9]+(?:[./][0-9]+)?(?:–[0-9]+)?(?:°[CF])?|[¼½¾⅓]/gu
  for (const [en, it] of Object.entries(dictionary())) {
    assert.deepEqual(it.match(numbers), en.match(numbers), en)
    if (/inch/.test(en)) assert.match(it, /pollic[ei]/)
    if (/minutes/.test(en)) assert.match(it, /minuti/)
    if (/seconds/.test(en)) assert.match(it, /secondi/)
  }
})

test('Italian copy retains dish names, allergen cautions and critical cooking details', () => {
  const it = dictionary()
  const dish = (id: string) => {
    const recipe = recipes.find((entry) => entry.id === id)
    assert.ok(recipe)
    return recipe
  }
  const warnings = (id: string) =>
    dish(id)
      .allergens.map(({ en }) => it[en])
      .join(' ')
  const checks = (id: string) =>
    dish(id)
      .steps.filter((step) => step.critical)
      .map(({ instruction }) => it[instruction.en])
      .join(' ')
  for (const id of ['adobo', 'tinola']) {
    assert.match(checks(id), /termometro/i)
    assert.match(checks(id), /74°C/)
    assert.match(checks(id), /oss[ao]/i)
  }
  assert.match(checks('pancit'), /opac/i)
  assert.match(checks('halo'), /4°C/)
  assert.match(checks('aglio'), /fuoco spento/i)
  assert.match(warnings('adobo'), /soia/i)
  assert.match(warnings('pancit'), /gamber/i)
  assert.match(warnings('kare'), /arachidi/i)
  assert.match(warnings('sinigang'), /pesce/i)
  assert.match(warnings('tinola'), /pesce/i)
  assert.match(warnings('halo'), /latte/i)
  assert.match(warnings('aglio'), /grano duro/i)
  const pasta = dish('aglio')
  assert.equal(it[pasta.title.en], 'Spaghetti aglio, olio e peperoncino')
  const method = pasta.steps.map(({ instruction }) => it[instruction.en]).join(' ')
  assert.match(method, /al dente/)
  assert.match(method, /30 secondi/)
  assert.match(method, /senza formaggio/)
  const gelato = dish('gelato')
  const pears = dish('pears')
  assert.equal(it[gelato.title.en], 'Gelato di limone')
  assert.equal(it[pears.title.en], 'Pere in sciroppo')
  assert.match(warnings('gelato'), /limone/i)
  assert.match(warnings('pears'), /pere.*limone/i)
  assert.match(checks('gelato'), /frigorifero/i)
  assert.match(checks('pears'), /frigorifero/i)
  const lemonMethod = gelato.steps.map(({ instruction }) => it[instruction.en]).join(' ')
  assert.match(lemonMethod, /10 minuti.*freddo.*assaggia.*filtra.*gelatiera/i)
  const pearMethod = pears.steps.map(({ instruction }) => it[instruction.en]).join(' ')
  assert.match(pearMethod, /metà.*torsol.*fuoco bassissimo.*tenere/i)
})
