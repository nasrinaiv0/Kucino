/** Finds the fill a photo dissolves into: its own lower colour, dark enough for white text. */
import sharp from 'sharp'

const LOWER_SHARE = 0.4
/** Dark roast, from the palette. White plates and grey portraits would otherwise melt into cold grey. */
const ROAST = [59, 38, 29] as const
const WARMTH = { grey: 0.62, colourful: 0.24 }
const COLOURFUL_FROM = 0.45
/** White on the fill. Above the 4.5 rule, as traces of the photo remain behind the name. */
export const TONE_CONTRAST = 8
const linear = (value: number) => {
  const share = value / 255
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
}
export function contrastWithWhite([red = 0, green = 0, blue = 0]: readonly number[]) {
  return 1.05 / (0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue) + 0.05)
}
/** Scaling all three channels keeps the hue. */
function darkened(color: number[]) {
  let next = color
  while (contrastWithWhite(next) < TONE_CONTRAST) next = next.map((value) => Math.floor(value * 0.96))
  return next
}
/** Leans towards the palette, more so the less colour the photo has of its own. */
function warmed(color: number[]) {
  const high = Math.max(...color)
  const richness = high ? Math.min(1, (high - Math.min(...color)) / high / COLOURFUL_FROM) : 0
  const share = WARMTH.grey + (WARMTH.colourful - WARMTH.grey) * richness
  // White on dark roast is about 14:1, so leaning towards it keeps white text readable.
  return color.map((value, i) => Math.round(value + ((ROAST[i] ?? value) - value) * share))
}
export async function toneOf(image: Buffer) {
  const { width, height } = await sharp(image).metadata()
  const top = Math.round(height * (1 - LOWER_SHARE))
  const strip = await sharp(image)
    .extract({ left: 0, top, width, height: height - top })
    // An average of many colours turns grey, so some of the richness is put back.
    .modulate({ saturation: 1.45 })
    .toBuffer()
  const average = [...(await sharp(strip).resize(1, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer())]
  const color = warmed(darkened(average))
  return `#${color.map((value) => value.toString(16).padStart(2, '0')).join('')}`
}
