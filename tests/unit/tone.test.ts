import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { contrastWithWhite, TONE_CONTRAST, toneOf } from '../../tools/tone.ts'

const plain = (background: string) =>
  sharp({ create: { width: 40, height: 50, channels: 3, background } })
    .webp({ lossless: true })
    .toBuffer()
const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))

test('white text stays readable on the fill of any photo', async () => {
  for (const color of ['#ffffff', '#ffee00', '#7fd4ff', '#806040', '#000000']) {
    const tone = channels(await toneOf(await plain(color)))
    assert.ok(contrastWithWhite(tone) >= TONE_CONTRAST, `${color} became ${tone}`)
  }
})
test('the fill keeps the hue of the photo', async () => {
  const [red = 0, green = 0, blue = 0] = channels(await toneOf(await plain('#d08040')))
  assert.ok(red > green && green > blue)
})
