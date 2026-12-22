import assert from 'node:assert/strict'
import test from 'node:test'
import { embedURL, videosFor } from '../../apps/mobile/videos/videos.ts'
import { videoLibrary } from '../../tools/videos.ts'

test('every recipe has video tutorials with well formed, unrepeated identifiers', async () => {
  const library = await videoLibrary('content/videos.json')
  const recipes = ['adobo', 'aglio', 'gelato', 'halo', 'kare', 'pancit', 'pears', 'sinigang', 'tinola']
  assert.deepEqual(Object.keys(library).sort(), recipes)
  const ids = Object.values(library).flatMap((videos) => videos.map((video) => video.id))
  assert.equal(new Set(ids).size, ids.length)
  for (const recipe of recipes) assert.ok(videosFor(recipe, library).length > 0, recipe)
})

test('a malformed video record is left out', () => {
  const library = { adobo: [{ id: '../etc', title: 'x', channel: null }, { id: 'FWjp0ieChzs' }] }
  assert.deepEqual(videosFor('adobo', library), [])
  assert.deepEqual(videosFor('constructor', library), [])
})

test('players use the privacy-enhanced host', () => {
  assert.match(embedURL('FWjp0ieChzs'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/FWjp0ieChzs\?/)
})
