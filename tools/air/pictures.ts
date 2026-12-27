// Turns what steam.cpp made into the small pictures of the cards.
//   node tools/air/pictures.ts steam|mist <moments.pgm>
import { mkdir, readFile } from 'node:fs/promises'
import sharp from 'sharp'

const OUTPUT = 'content/air'
/** Each is stretched to several times its size on a phone; nothing in it has a sharp edge. */
const SIZE = 230
/** How far the finest drops spread round the folds, in points of the drawn picture. */
const CLOUD = 13
const WARM_WHITE = [255, 250, 242]
const [kind = '', source = ''] = process.argv.slice(2)

/** Colour is one value; the picture lives in how much of it covers what lies below. */
async function cover(alpha: Uint8Array, width: number, height: number, colour: readonly number[]) {
  const pixels = Buffer.alloc(width * height * 4)
  for (let i = 0; i < alpha.length; i++) pixels.set([...colour, alpha[i] ?? 0], i * 4)
  await mkdir(OUTPUT, { recursive: true })
  const { size } = await sharp(pixels, { raw: { width, height, channels: 4 } })
    // WebP keeps such soft cover either whole, at four times the size, or in visible steps.
    .avif({ quality: 58, effort: 7, chromaSubsampling: '4:2:0' })
    .toFile(`${OUTPUT}/${kind}.avif`)
  console.log(kind, width, height, size, 'bytes')
}

/** Reads the 16-bit grey of steam.cpp, which sharp does not. */
async function grey(path: string) {
  const file = await readFile(path)
  const head = /^P5\n(\d+) (\d+)\n65535\n/.exec(file.subarray(0, 40).toString('latin1'))
  if (!head) throw new Error(`Not a 16-bit picture: ${path}`)
  const [width, height] = [Number(head[1]), Number(head[2])]
  const body = file.subarray(head[0].length)
  return {
    width,
    height,
    value: Float32Array.from({ length: width * height }, (_, i) => body.readUInt16BE(i * 2)),
  }
}
type Grey = Awaited<ReturnType<typeof grey>>
/** Values from 0 to 1 at another size, or far softer. */
async function redrawn({ width, height, value }: Grey, change: (image: sharp.Sharp) => sharp.Sharp) {
  const pixels = Uint16Array.from(value, (one) => Math.round(Math.min(1, one) * 65535))
  const image = sharp(pixels, { raw: { width, height, channels: 1 } }).toColourspace('grey16')
  const { data, info } = await change(image).raw({ depth: 'ushort' }).toBuffer({ resolveWithObject: true })
  const read = new Uint16Array(data.buffer, data.byteOffset, info.width * info.height)
  return { width: info.width, height: info.height, value: Float32Array.from(read, (one) => one / 65535) }
}
const ease = (share: number) => {
  const t = Math.min(1, Math.max(0, share))
  return t * t * (3 - 2 * t)
}
/** Bright folds in a soft cloud of the finest drops, as steam looks against a dark room. */
async function vapour() {
  const drops = await grey(source)
  const { width, height, value } = drops
  const strong = Float32Array.from(value).sort()[Math.floor(value.length * 0.985)] ?? 1
  const folds = { width, height, value: value.map((one) => one / strong / 4) }
  const cloud = await redrawn(folds, (image) => image.blur(CLOUD))
  const moment = width / 4
  // Steam is hardly seen where it leaves the food, which must stay clear. Mist starts lower down.
  const [above, below] = kind === 'steam' ? [0.12, 0.5] : [0.45, 0.12]
  const veil = folds.value.map((fold, i) => {
    const x = ((i % width) % moment) / moment
    const y = Math.floor(i / width) / height
    // It thins as it goes, faster than the eye would like: what stands over the food shows best.
    const far = kind === 'steam' ? 1 - y : y
    const thick = 1 - Math.exp(-4 * (0.8 + 2.6 * far) * (0.95 * fold + 1.5 * (cloud.value[i] ?? 0)))
    return thick * ease(Math.min(x, 1 - x) / 0.16) * ease(y / above) * ease((1 - y) / below)
  })
  const small = await redrawn({ width, height, value: veil }, (image) => image.resize(SIZE * 4))
  await cover(
    Uint8Array.from(small.value, (one) => Math.round(one * 240)),
    small.width,
    small.height,
    WARM_WHITE,
  )
}
await vapour()
