import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import sharp from 'sharp'
import { photosFor } from '../../apps/mobile/gallery/photos.ts'
import { photoLibrary } from '../../tools/photos.ts'

const root = await mkdtemp(join(tmpdir(), 'photos-'))
after(() => rm(root, { recursive: true, force: true }))
// The build decodes every picture, so the fixture is a real one.
const webp = await sharp({ create: { width: 1200, height: 900, channels: 3, background: '#a0672a' } })
  .webp()
  .toBuffer()
const sha = createHash('sha256').update(webp).digest('hex')
await writeFile(join(root, 'adobo-1.webp'), webp)
await writeFile(join(root, 'adobo-1-t.webp'), webp)
const entry = {
  file: 'adobo-1.webp',
  sha256: sha,
  thumb: 'adobo-1-t.webp',
  thumbSha256: sha,
  width: 1200,
  height: 900,
  title: 'Adobo',
  author: 'A. Cook',
  license: 'CC BY-SA 4.0',
  licenseURL: 'https://creativecommons.org/licenses/by-sa/4.0/',
  source: 'https://commons.wikimedia.org/wiki/File:Adobo.jpg',
}
const emit = async (name: string) => `/${name}`
async function library(change: object) {
  await writeFile(join(root, 'manifest.json'), JSON.stringify({ adobo: [{ ...entry, ...change }] }))
  return photoLibrary(root, emit)
}

test('a verified, openly licensed photo reaches the app', async () => {
  const [photo] = photosFor('adobo', await library({}))
  assert.match(photo?.src ?? '', /^\/adobo-1-[0-9a-f]{16}\.webp$/)
  assert.equal(photo?.author, 'A. Cook')
  assert.match(photo?.tone ?? '', /^#[0-9a-f]{6}$/)
})

test('a changed file, closed licence, unsafe link or outside path stops the build', async () => {
  for (const change of [
    { sha256: '0'.repeat(64) },
    { license: 'CC BY-NC 4.0' },
    { license: 'CC BY-ND 2.0' },
    { license: 'All rights reserved' },
    { source: 'javascript:alert(1)' },
    { licenseURL: 'http://example.test/' },
    { file: '../manifest.json' },
    { extra: true },
    { width: 4000 },
  ])
    await assert.rejects(library(change), JSON.stringify(change))
})

test('no manifest means no gallery', async () => {
  assert.deepEqual(await photoLibrary(join(root, 'absent'), emit), {})
})

test('the app drops records that are not exactly a photo', () => {
  const good = { ...entry, src: '/adobo-1.webp', thumb: '/adobo-1-t.webp', tone: '#302010' }
  const bad = { ...good, src: 'https://elsewhere.test/x.webp' }
  const styled = { ...good, tone: 'red;background:url(//elsewhere.test)' }
  assert.equal(photosFor('adobo', { adobo: [good, bad, styled, null, 4] }).length, 1)
  assert.deepEqual(photosFor('__proto__', {}), [])
  assert.deepEqual(photosFor('adobo', null), [])
})
