// node tools/dish3d/beside.ts <dish> : the photograph, the picture that is live now, and the new one, side by side.
// Also puts the sheet and this picture together in ready/<dish>.sheet.jpg, for whoever looks at the pull request.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const SIDE = 720
const [dish = ''] = process.argv.slice(2)
const still = `tools/dish3d/ready/${dish}.webp`
const photo = ['webp', 'avif']
  .map((kind) => join('content/menu', `${dish.replaceAll('_', '-')}-2.${kind}`))
  .find(existsSync)
/** The picture of the last commit, or nothing for a dish that is new in 3D. */
function kept() {
  try {
    const stdio = ['ignore', 'pipe', 'ignore'] as ['ignore', 'pipe', 'ignore']
    return execFileSync('git', ['show', `HEAD:content/plated/${dish}.webp`], {
      maxBuffer: 16 * 1024 ** 2,
      stdio,
    })
  } catch {
    return undefined
  }
}
const pictures = [photo, kept(), still].filter((one) => one !== undefined)
const tiles = await Promise.all(
  pictures.map((one) =>
    sharp(one).resize(SIDE, SIDE, { fit: 'cover' }).flatten({ background: '#e9dcc9' }).png().toBuffer(),
  ),
)
const file = `.cache/dish3d/beside/${dish}.jpg`
await sharp({ create: { width: SIDE * tiles.length, height: SIDE, channels: 3, background: '#888' } })
  .composite(tiles.map((input, i) => ({ input, left: i * SIDE, top: 0 })))
  .jpeg({ quality: 88 })
  .toFile(file)
const WIDE = 1400
const parts = await Promise.all(
  [`.cache/dish3d/one/${dish}.jpg`, file].map((one) =>
    sharp(one).resize({ width: WIDE }).jpeg({ quality: 90 }).toBuffer({ resolveWithObject: true }),
  ),
)
const [top = 0, under = 0] = parts.map(({ info }) => info.height)
await sharp({ create: { width: WIDE, height: top + under, channels: 3, background: '#888' } })
  .composite(parts.map(({ data }, i) => ({ input: data, left: 0, top: i * top })))
  .jpeg({ quality: 78 })
  .toFile(`tools/dish3d/ready/${dish}.sheet.jpg`)
console.log(
  `side by side: ${file} (photograph, ${tiles.length > 2 ? 'live now, new' : 'new; not in 3D before'})`,
)
