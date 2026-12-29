// Has the forge retouch a dish that was built piece by piece: hollows, texture, balance and broth.
import sharp from 'sharp'
import { z } from 'zod'
import { retouch } from './engine.ts'
import { type Finished, type Model, partsOf, picturesOf, RETURNED, repaint, SENT } from './model.ts'

const gain = z.tuple([z.number(), z.number(), z.number()])
/** What the plan of a dish may say about it. All of it is measured against the photograph. */
export const touching = z.object({
  depth: z.number().min(0).max(1.2).default(1),
  crisp: z.number().min(0).max(3).default(1),
  fat: z.number().min(0).max(2).default(0.5),
  balance: z
    .array(gain)
    .length(3)
    .default([
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ]),
  colour: z.number().min(0.6).max(1.5).default(1),
  contrast: z.number().min(0.6).max(1.6).default(1),
})
export type Touching = z.infer<typeof touching>
const PIECES = /^pictured pieces/i
const CLEAR = /^pictured pieces clear/i
/** The vessel's inside wears a photograph too, and the food throws its small shadows on it. */
const WORN = /^(pictured|glazed inside)/i
const LARGEST = 2048
/** From this much sauce on, as the plan says it (`wet`), what shines between the pieces is a liquid. */
const SAUCED = 0.75
type Plan = Touching & { soup?: boolean | undefined; wet?: number | undefined }

/** The finished points without what the forge added to them. */
function sent({ points, faces }: Finished) {
  const count = points.length / RETURNED
  const result = new Float32Array(count * SENT)
  for (let i = 0; i < count; i++) result.set(points.subarray(i * RETURNED, i * RETURNED + SENT), i * SENT)
  return { points: result, faces }
}
/** Strewn and spun food has its colour in its corners and wears one white spot of the picture. */
function strewn({ points }: Finished) {
  let [low, high] = [Infinity, -Infinity]
  for (let i = 10; i < points.length; i += RETURNED) {
    low = Math.min(low, points[i] ?? low)
    high = Math.max(high, points[i] ?? high)
  }
  return high - low < 0.004
}
export async function touchUp(tool: string, model: Model, meshes: Finished[], seed: number, plan: Plan) {
  const parts = partsOf(model)
  if (!parts.some(({ material }) => PIECES.test(material.name))) return
  const pictures = new Map<number, { bumps: number | undefined; shine: number | undefined }>()
  for (const part of parts) {
    const { colour, bumps, shine } = picturesOf(model, part)
    if (colour === undefined || !WORN.test(part.material.name)) continue
    const known = pictures.get(colour)
    pictures.set(colour, { bumps: known?.bumps ?? bumps, shine: known?.shine ?? shine })
  }
  // A shine on a dry plate or on chocolate is not something poured.
  const poured = plan.soup || (plan.wet ?? 0) >= SAUCED
  const plain = meshes.map(sent)
  for (const [colour, { bumps, shine }] of pictures) {
    if (bumps === undefined || shine === undefined) continue
    const { width = 0 } = await sharp(repaint.read(model, colour)).metadata()
    const { width: less = 0 } = await sharp(repaint.read(model, shine)).metadata()
    const size = Math.min(LARGEST, width)
    const pixels = (image: number, side: number) =>
      sharp(repaint.read(model, image))
        .resize(side, side, { fit: 'fill' })
        .removeAlpha()
        .toColourspace('srgb')
        .raw()
        .toBuffer()
    const all = parts.map((part, i) => {
      const mesh = plain[i]
      const done = meshes[i]
      if (!mesh || !done) throw new Error('Missing finished mesh')
      const mine = picturesOf(model, part).colour === colour && WORN.test(part.material.name)
      // What the eye passes through takes the shade of what lies under it, and needs none of its own.
      const glassy = CLEAR.test(part.material.name)
      const worn = !mine || (glassy && strewn(done)) ? 'not' : strewn(done) ? 'corners' : 'sheet'
      return { mesh, worn } as const
    })
    const done = await retouch(
      tool,
      {
        seed,
        depth: plan.depth,
        fine: 0.5 * plan.crisp,
        broad: 0.3 * plan.crisp,
        fat: poured ? plan.fat * (plan.soup ? 1 : 0) : -1,
        gain: plan.balance,
        colour: plan.colour,
        contrast: plan.contrast,
      },
      {
        size,
        less,
        colour: await pixels(colour, size),
        bumps: await pixels(bumps, size),
        shine: await pixels(shine, less),
        all,
      },
    )
    const jpeg = (data: Uint8Array, side: number, quality: number) =>
      sharp(data, { raw: { width: side, height: side, channels: 3 } })
        .jpeg({ quality, chromaSubsampling: '4:4:4' })
        .toBuffer()
    repaint.write(model, colour, await jpeg(done.colour, size, 95))
    repaint.write(model, bumps, await jpeg(done.bumps, size, 95))
    repaint.write(model, shine, await jpeg(done.shine, less, 90))
    done.corners.forEach((colours, i) => {
      const points = meshes[i]?.points
      if (!colours || !points) return
      for (let p = 0; p < colours.length / 3; p++)
        for (let k = 0; k < 3; k++) points[p * RETURNED + 6 + k] = colours[p * 3 + k] ?? 0
    })
    for (const part of parts)
      if (poured && picturesOf(model, part).colour === colour && part.material.extras)
        part.material.extras = { ...part.material.extras, poured: 1 }
  }
}
