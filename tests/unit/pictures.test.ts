import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import sharp from 'sharp'
import { photosFor } from '../../apps/mobile/gallery/photos.ts'
import { MADE, photoManifest } from '../../tools/photos.ts'
import { addPictures, SHOTS } from '../../tools/pictures.ts'

const root = await mkdtemp(join(tmpdir(), 'kucino-pictures-'))
after(() => rm(root, { recursive: true, force: true }))

const [from, shelf] = [join(root, 'from'), join(root, 'shelf')]
await Promise.all([from, shelf].map((dir) => import('node:fs/promises').then((fs) => fs.mkdir(dir))))
async function picture(name: string, shade: number, width = 1600, height = 1200) {
  const background = { r: shade, g: 90, b: 40 }
  const data = await sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer()
  await writeFile(join(from, name), data)
}
const line = (shot: number, file = `adobo-${shot}.png`) => ({
  recipe: 'adobo',
  shot,
  file,
  title: `Chicken adobo, view ${shot}`,
  prompt: 'A real plate of chicken adobo',
  tool: 'Test picture maker',
})
const list = (lines: unknown) => writeFile(join(from, 'list.json'), JSON.stringify(lines))
const shown = async () =>
  photoManifest.parse(JSON.parse(await readFile(join(shelf, 'manifest.json'), 'utf8'))).adobo ?? []

test('made pictures lead the dish in order, credited as AI images', async () => {
  for (const shot of SHOTS) await picture(`adobo-${shot}.png`, shot * 40)
  await list([...SHOTS].reverse().map((shot) => line(shot)))
  await addPictures(from, shelf, ['adobo'])
  const entries = await shown()
  assert.deepEqual(
    entries.map((entry) => entry.title.at(-1)),
    ['1', '2', '3', '4', '5'],
  )
  assert.ok(entries.every((entry) => entry.license === MADE && entry.source === null))
  const record = JSON.parse(await readFile(join(shelf, 'made.json'), 'utf8'))
  assert.equal(record.length, SHOTS.length)
  assert.equal(record[0].prompt, 'A real plate of chicken adobo')
})
test('a new take replaces only its own view', async () => {
  const before = await shown()
  await picture('again.png', 250)
  await list([line(3, 'again.png')])
  await addPictures(from, shelf, ['adobo'])
  const entries = await shown()
  assert.equal(entries.length, SHOTS.length)
  assert.deepEqual(
    entries.map((entry, i) => entry.file === before[i]?.file),
    [true, true, false, true, true],
  )
})
test('small, badly shaped, unknown or escaping pictures add nothing', async () => {
  const before = await shown()
  await picture('small.png', 10, 800, 600)
  await picture('square.png', 20, 1600, 1600)
  for (const bad of [
    [line(1, 'small.png')],
    [line(1, 'square.png')],
    [line(1, '../shelf/manifest.json')],
    [line(6)],
    [{ ...line(1), recipe: 'pizza' }],
    [line(1), line(1)],
    [line(1, 'again.png'), line(2, 'small.png')],
  ]) {
    await list(bad)
    await assert.rejects(addPictures(from, shelf, ['adobo']))
  }
  assert.deepEqual(await shown(), before)
})
test('the app shows an AI image without a source page, and nothing else unsourced', () => {
  const photo = {
    src: '/a.webp',
    thumb: '/b.webp',
    width: 1600,
    height: 1200,
    title: 'Adobo',
    author: 'Kucino',
    license: MADE,
    licenseURL: null,
    source: null,
    tone: '#3b261d',
  }
  assert.equal(photosFor('adobo', { adobo: [photo] }).length, 1)
  assert.equal(photosFor('adobo', { adobo: [{ ...photo, license: 'CC BY 4.0' }] }).length, 0)
})
