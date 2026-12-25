import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { fill, readWords } from '../../apps/mobile/shell/words.ts'
import { audit, english, forms, gaps, read, sheet } from '../../tools/locales.ts'

const texts = (source: string) => read(source, 'x.ts').found.map((one) => one.english)

test('the reader finds the English text of each call and nothing else', () => {
  assert.deepEqual(texts(`t('Save', 'I-save', 'Salva')`), ['Save'])
  assert.deepEqual(texts(`el('p', '', t(\n  'It’s "done"',\n  'Tapos',\n  'Fatto',\n))`), ['It’s "done"'])
  assert.deepEqual(texts(`t("Don't", 'Huwag', 'No')`), ["Don't"])
  assert.deepEqual(texts('t(`Plain`, `a`, `b`)'), ['Plain'])
  // Inside a template the code is still code, and its text is not.
  assert.deepEqual(texts("`${t('Step', 'Hakbang', 'Passo')}: don't t('No', 'x', 'y')`"), ['Step'])
  // Comments, strings, patterns and other names ending in t are passed over.
  assert.deepEqual(texts(`// t('A', 'a', 'a')\n/* t('B', 'b', 'b') */\nconst s = "t('C', 'c', 'c')"`), [])
  assert.deepEqual(texts(`x.replace(/'/g, '’'); t('After', 'a', 'a')`), ['After'])
  assert.deepEqual(texts(`a / b / t('Divided', 'a', 'a')`), ['Divided'])
  assert.deepEqual(texts(`count('A', 'a', 'a'); el.t('B', 'b', 'b'); export function t(en: string) {}`), [])
})
test('a text the reader cannot take as written is an error, not a gap', () => {
  // Built from parts so the test's own source has no template for a tool to tidy away.
  assert.equal(read(['t(`$', '{n} dishes`, `x`, `y`)'].join(''), 'x.ts').unread.length, 1)
  assert.equal(read("t(name, 'x', 'y')", 'x.ts').unread.length, 1)
  assert.equal(read("t('A' + b, 'x', 'y')", 'x.ts').unread.length, 1)
})
test('counted texts give both forms, and mark the one languages may need more of', () => {
  const { found, unread } = read(
    "tn(list[0].size, ['{n} dish', '{n} putahe', '{n} piatto'], ['{n} dishes', '{n} putahe', '{n} piatti'], { a })",
    'x.ts',
  )
  assert.deepEqual(unread, [])
  assert.deepEqual(
    found.map((one) => [one.english, one.counts ?? false]),
    [
      ['{n} dish', false],
      ['{n} dishes', true],
    ],
  )
  assert.equal(read('tn(n, one, other)', 'x.ts').unread.length, 1)
  assert.deepEqual(read('export function tn(n: number, one: Texts) {}', 'x.ts'), { found: [], unread: [] })
})
test('gaps are filled by name and an unknown gap is left to be seen', () => {
  assert.equal(fill('Step {n} of {total}', { n: 2, total: 6 }), 'Step 2 of 6')
  assert.equal(fill('{total} · {n} · {n}', { n: 'a', total: 'b' }), 'b · a · a')
  assert.equal(fill('Hello {who}', {}), 'Hello {who}')
  assert.deepEqual(gaps('Step {n} of {total}'), ['{n}', '{total}'])
})
test('a catalogue is read as text for text, whatever else is in it', () => {
  assert.deepEqual(readWords({ Save: 'Speichern', Empty: ' ', Odd: 3, Nested: { a: 'b' } }), {
    Save: 'Speichern',
  })
  assert.deepEqual(readWords(['Save']), {})
  assert.deepEqual(readWords(null), {})
})
test('a catalogue is checked for missing, unused and broken texts', () => {
  assert.deepEqual(forms('en'), [])
  assert.deepEqual(forms('ru'), ['few', 'many'])
  assert.deepEqual(forms('ja'), [])
  const all = ['Save', '{n} dish', '{n} dishes']
  const russian = {
    Save: 'Сохранить',
    '{n} dish': '{n} блюдо',
    '{n} dishes': '{n} блюда',
    '{n} dishes#few': '{n} блюда',
  }
  assert.deepEqual(audit('ru', russian, all, ['{n} dishes']), {
    missing: ['{n} dishes#many'],
    extra: [],
    broken: [],
  })
  assert.deepEqual(
    audit('de', { Save: 'Speichern', Old: 'Alt', '{n} dish': 'Gericht', '{n} dishes': '{n} Gerichte' }, all, [
      '{n} dishes',
    ]),
    {
      missing: [],
      extra: ['Old'],
      broken: ['{n} dish'],
    },
  )
})
test('a translator’s sheet is read by its numbers, and a line that cannot be placed is reported', () => {
  const all = ['Save', '{n} dishes']
  assert.deepEqual(sheet('0\tСохранить\n1\t{n} блюд\n1#few\t{n} блюда\n\n', all), {
    words: { Save: 'Сохранить', '{n} dishes': '{n} блюд', '{n} dishes#few': '{n} блюда' },
    wrong: [],
  })
  assert.deepEqual(sheet('7\tNowhere\n0\t \nno number\n0\tA\n0\tB', all).wrong, [
    '7\tNowhere',
    '0\t ',
    'no number',
    'twice: 0',
  ])
})
test('every text of the app can be read, and every catalogue matches the app', async () => {
  const { texts: all, counts, unread } = await english()
  // The planner's texts are being rewritten in another change and are converted there.
  assert.deepEqual(
    unread.filter(({ file }) => !file.startsWith('apps/mobile/plan/')),
    [],
  )
  assert.ok(all.length > 250)
  for (const text of all) assert.ok(text.trim(), 'an empty text')
  const dir = 'apps/mobile/locales'
  for (const name of (await readdir(dir).catch(() => [])).filter((file) => file.endsWith('.json'))) {
    const words = readWords(JSON.parse(await readFile(`${dir}/${name}`, 'utf8')))
    assert.deepEqual(
      audit(name.slice(0, -5), words, all, counts),
      { missing: [], extra: [], broken: [] },
      name,
    )
  }
})
