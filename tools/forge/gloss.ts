// Makes a dish raised from a photograph look moist: reads its picture, asks the forge where it is
// wet, and writes that into the picture of its shine. Also finds what would fall out of it.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp, { type Sharp } from 'sharp'
import { z } from 'zod'
import { moisten } from './engine.ts'
import { type Model, meshOf, type Part, partsOf, picturesOf, repaint, SENT } from './model.ts'
import { touching } from './touch.ts'

const colour = z.string().regex(/^#[0-9a-f]{6}$/)
export const spill = z.strictObject({
  kind: z.enum(['sauce', 'crumbs']),
  colors: z.array(colour).min(1).max(8),
})
export type Spill = z.infer<typeof spill>
/** What the plan of a dish says that the forge needs. Its other keys are for Python. */
const serving = z.object({
  soup: z.boolean().optional(),
  /** 0 for a dry crust, 1 for something under sauce. */
  wet: z.number().min(0).max(1).optional(),
  /** False for smooth food. On it the photograph, folded down over a steep side, looks like torn paint. */
  fold: z.boolean().optional(),
  spills: z.enum(['sauce', 'crumbs', 'nothing']).optional(),
  /** Colours of what falls. Left out, they are read from the photograph. */
  drops: z.array(colour).min(1).max(8).optional(),
  ...touching.partial().shape,
})
export type Serving = z.input<typeof serving>
/** What is written about every dish: dishes.json, and the folder PLANS that tools/dish3d fills (see tools/plated/menu.py). */
export async function servings(more = process.env.PLANS) {
  const read = async (...path: string[]): Promise<unknown> =>
    JSON.parse(await readFile(join(...path), 'utf8'))
  const files = more ? (await readdir(more)).filter((file) => file.endsWith('.json')) : []
  const plans = await Promise.all(
    files.map(async (file) => [file.slice(0, -5), await read(more ?? '', file)]),
  )
  return z
    .record(z.string(), serving)
    .parse(Object.assign({}, await read('tools/plated/dishes.json'), Object.fromEntries(plans)))
}

const FOOD = /^pictured/i
/** Foods that stay dry whatever lies beside them, by the names of their pieces. */
const DRY = /rice|bread|bun|naan|roti|dough|crust|flour|cracker|wafer/i
const DRYNESS = 0.3
/** Whole pieces say themselves how they shine (tools/plated/bodies.py): batter hardly, a glaze fully. */
const PIECES = /^pictured pieces/i
const [CHALK, FILM] = [0.7, 0.42]
const LARGEST = 1024

type Shine = { image: number; parts: Part[] }
/** Foods that share one picture of their shine, which is most often all of them. */
function shines(model: Model) {
  const found = new Map<number, Shine>()
  for (const part of partsOf(model)) {
    const image = picturesOf(model, part).shine
    if (image === undefined || !FOOD.test(part.material.name)) continue
    const one = found.get(image) ?? { image, parts: [] }
    one.parts.push(part)
    found.set(image, one)
  }
  return [...found.values()]
}
/** Marks every spot of the picture that a part wears. */
function wears(model: Model, part: Part, size: number, value: number, into: Uint8Array) {
  const { points, faces } = meshOf(model, part)
  const at = (corner: number, k: number) => (points[(faces[corner] ?? 0) * SENT + 9 + k] ?? 0) * size - 0.5
  for (let i = 0; i < faces.length; i += 3) {
    const [ax, ay, bx, by, cx, cy] = [
      at(i, 0),
      at(i, 1),
      at(i + 1, 0),
      at(i + 1, 1),
      at(i + 2, 0),
      at(i + 2, 1),
    ]
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (Math.abs(area) < 1e-9) continue
    const [left, right] = [Math.max(0, Math.floor(Math.min(ax, bx, cx))), Math.ceil(Math.max(ax, bx, cx))]
    const [top, low] = [Math.max(0, Math.floor(Math.min(ay, by, cy))), Math.ceil(Math.max(ay, by, cy))]
    for (let y = top; y <= Math.min(size - 1, low); y++)
      for (let x = left; x <= Math.min(size - 1, right); x++) {
        const b = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area
        const c = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area
        // A little over the edge, so no line of dry spots is left along a seam.
        if (b > -0.6 && c > -0.6 && b + c < 1.6) into[y * size + x] = value
      }
  }
}
const hex = (rgb: readonly number[]) =>
  `#${rgb
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
type Rgb = [number, number, number]
const apart = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** How bright and strong a colour is. `strong` says how much a grey one loses by being grey. */
const vivid = (rgb: Rgb, strong: number) =>
  Math.max(...rgb) * (1 - (strong * Math.min(...rgb)) / Math.max(1, ...rgb))
/** The colour of the sauce: where it lies deepest, as it looks in the light and not in the shade. */
function sauceOf(seen: { rgb: Rgb; film: number; liquid: number }[]) {
  const wettest = seen.toSorted((a, b) => b.liquid - a.liquid || b.film - a.film)
  const some = wettest.slice(0, Math.max(1, Math.ceil(wettest.length * 0.3)))
  // Pale broth is judged by its light as much as by its colour, or its noodles would win. Where there is
  // no open liquid the sauce only coats the food, and its strong colour tells it from meat and bone.
  const strong = (some.at(-1)?.liquid ?? 0) > 0.5 ? 0.5 : 1
  some.sort((a, b) => vivid(b.rgb, strong) - vivid(a.rgb, strong))
  const lit = some.slice(Math.floor(some.length * 0.05), Math.max(1, Math.ceil(some.length * 0.4)))
  const sum = lit.reduce<Rgb>(
    (all, { rgb }) => [all[0] + rgb[0], all[1] + rgb[1], all[2] + rgb[2]],
    [0, 0, 0],
  )
  return [hex(sum.map((v) => v / lit.length))]
}
/** A handful of colours as unlike each other as the food allows: a leaf, a seed, a crumb. */
function crumbsOf(seen: { rgb: Rgb }[]) {
  const [first] = seen.toSorted((a, b) => vivid(b.rgb, 0.67) - vivid(a.rgb, 0.67))
  if (!first) return []
  const chosen: Rgb[] = [first.rgb]
  while (chosen.length < 5) {
    let best: Rgb = first.rgb
    let far = 0
    for (const { rgb } of seen) {
      const near = Math.min(...chosen.map((one) => apart(one, rgb)))
      // Burnt spots and shadows are not something that falls.
      if (Math.max(...rgb) > 70 && near > far) [best, far] = [rgb, near]
    }
    if (far < 24) break
    chosen.push(best)
  }
  return chosen.map(hex)
}

/** Paints how wet the food is into the model, and says what would spill. */
export async function gloss(tool: string, model: Model, plan: Serving): Promise<Spill | null> {
  const soup = plan.soup ?? partsOf(model).some(({ material }) => /^pictured soup/i.test(material.name))
  const wet = plan.wet ?? (soup ? 0.9 : 0.6)
  const kind = plan.spills ?? (soup ? 'sauce' : 'crumbs')
  const seen: { rgb: Rgb; film: number; liquid: number }[] = []
  for (const { image, parts } of shines(model)) {
    const shine = sharp(repaint.read(model, image))
    const { width = 0, height = 0 } = await shine.metadata()
    const size = Math.min(LARGEST, Math.max(width, height))
    // The vessel wears the whole photograph, so what lies on the food is on it too.
    const whole = partsOf(model).find(
      (part) => picturesOf(model, part).shine === image && !FOOD.test(part.material.name),
    )
    const photo = [whole, ...parts].flatMap((part) => (part && picturesOf(model, part).colour) ?? [])[0]
    if (photo === undefined || size < 64) continue
    const pixels = (source: Sharp) =>
      source.resize(size, size, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer()
    const [colours, rough] = await Promise.all([pixels(sharp(repaint.read(model, photo))), pixels(shine)])
    const food = new Uint8Array(size * size)
    for (const part of parts)
      wears(model, part, size, DRY.test(part.material.name) ? 255 * DRYNESS : 255, food)
    if (parts.some(({ material }) => PIECES.test(material.name)))
      for (let i = 0; i < food.length; i++)
        if (food[i]) {
          const film = (CHALK - (rough[i * 3 + 1] ?? 255) / 255) / FILM
          food[i] = Math.round(255 * Math.min(1, Math.max(0.04, film) / Math.max(wet, 0.05)))
        }
    const spots = new Uint8Array(size * size * 4)
    for (let i = 0; i < food.length; i++) {
      for (let k = 0; k < 3; k++) spots[i * 4 + k] = colours[i * 3 + k] ?? 0
      spots[i * 4 + 3] = rough[i * 3 + 1] ?? 255
    }
    const done = await moisten(tool, { size, wet, spots, food })
    repaint.write(
      model,
      image,
      await sharp(done, { raw: { width: size, height: size, channels: 3 } })
        .jpeg({ quality: 88, chromaSubsampling: '4:4:4' })
        .toBuffer(),
    )
    for (const { material } of parts) {
      // Every side of a whole piece has a skin of its own, so none is borrowed from its top.
      const laid = plan.fold === false || PIECES.test(material.name)
      material.extras = { ...(material.extras ?? {}), moist: 1, ...(laid && { laid: 1 }) }
    }
    // A spot in every eighth row and column tells enough of the colours.
    for (let y = 4; y < size; y += 8)
      for (let x = 4; x < size; x += 8) {
        const i = y * size + x
        const [film = 0, , liquid = 0] = done.subarray(i * 3, i * 3 + 3)
        if (food[i] && film > 40 * wet)
          seen.push({
            rgb: [colours[i * 3] ?? 0, colours[i * 3 + 1] ?? 0, colours[i * 3 + 2] ?? 0],
            film,
            liquid,
          })
      }
  }
  if (kind === 'nothing') return null
  const colors = plan.drops ?? (kind === 'sauce' ? sauceOf(seen) : crumbsOf(seen))
  return colors.length && seen.length ? { kind, colors } : null
}
