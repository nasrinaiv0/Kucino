import sharp from 'sharp'
import { z } from 'zod'
import { encodeGlb, parseGlb } from '../validate.ts'

/** Values per point sent to the forge: place, normal, colour, texture place, tangent. */
export const SENT = 15
/** The same, plus open light and light carried through. */
export const RETURNED = 17
export type Mesh = { points: Float32Array; faces: Uint32Array }
export type Finished = Mesh

const index = z.int().nonnegative()
const texture = z.looseObject({ index, texCoord: index.optional() })
const material = z.looseObject({
  name: z.string(),
  alphaMode: z.string().optional(),
  occlusionTexture: texture.extend({ strength: z.number().optional() }).optional(),
  pbrMetallicRoughness: z.looseObject({ baseColorTexture: texture.optional() }).optional(),
})
const accessor = z.looseObject({
  bufferView: index,
  byteOffset: index.optional(),
  componentType: z.union([z.literal(5123), z.literal(5125), z.literal(5126)]),
  count: index,
  type: z.enum(['SCALAR', 'VEC2', 'VEC3', 'VEC4']),
})
const document = z.looseObject({
  asset: z.looseObject({ version: z.literal('2.0'), extras: z.looseObject({}).optional() }),
  meshes: z.array(
    z.looseObject({
      primitives: z.array(
        z.looseObject({ attributes: z.record(z.string(), index), indices: index, material: index }),
      ),
    }),
  ),
  nodes: z.array(z.looseObject({ extras: z.unknown().optional() })),
  materials: z.array(material),
  textures: z.array(z.looseObject({ source: index })).optional(),
  images: z.array(z.looseObject({ bufferView: index })).optional(),
  accessors: z.array(accessor),
  bufferViews: z.array(z.looseObject({ byteOffset: index.optional(), byteLength: index })),
})
type Document = z.infer<typeof document>
export type Model = { doc: Document; bin: Buffer }
export type Part = { material: z.infer<typeof material>; attributes: Record<string, number>; indices: number }
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as const

export const open = (data: Buffer): Model => {
  const { json, bin } = parseGlb(data)
  return { doc: document.parse(json), bin }
}
export const partsOf = ({ doc }: Model): Part[] =>
  doc.meshes.flatMap((mesh) =>
    mesh.primitives.map((part) => {
      const found = doc.materials[part.material]
      if (!found) throw new Error('Missing material')
      return { material: found, attributes: part.attributes, indices: part.indices }
    }),
  )
/** One value stream. Whole numbers become shares of their largest value, except indices. */
function values({ doc, bin }: Model, at: number, whole = false) {
  const entry = doc.accessors[at]
  const view = entry && doc.bufferViews[entry.bufferView]
  if (!entry || !view) throw new Error('Missing values')
  const count = entry.count * WIDTH[entry.type]
  const start = (view.byteOffset ?? 0) + (entry.byteOffset ?? 0)
  const result = new Float64Array(count)
  for (let i = 0; i < count; i++)
    if (entry.componentType === 5126) result[i] = bin.readFloatLE(start + i * 4)
    else if (entry.componentType === 5125) result[i] = bin.readUInt32LE(start + i * 4)
    else result[i] = bin.readUInt16LE(start + i * 2) / (whole ? 1 : 65535)
  return result
}
/** Metres in the file, centimetres in the forge. */
const SCALE = 100
export function meshOf(model: Model, part: Part): Mesh {
  // A layer that the forge has yet to fill.
  if (part.indices < 0) return { points: new Float32Array(), faces: new Uint32Array() }
  const { POSITION, NORMAL, COLOR_0, TEXCOORD_0, TANGENT } = part.attributes
  if (POSITION === undefined || NORMAL === undefined || COLOR_0 === undefined)
    throw new Error('Incomplete mesh')
  const streams = [
    { from: values(model, POSITION).map((v) => v * SCALE), width: 3, use: 3 },
    { from: values(model, NORMAL), width: 3, use: 3 },
    { from: values(model, COLOR_0), width: 4, use: 3 },
    { from: TEXCOORD_0 === undefined ? null : values(model, TEXCOORD_0), width: 2, use: 2 },
    { from: TANGENT === undefined ? null : values(model, TANGENT), width: 4, use: 4 },
  ]
  const count = (streams[0]?.from?.length ?? 0) / 3
  const points = new Float32Array(count * SENT)
  for (let i = 0; i < count; i++) {
    let at = i * SENT
    for (const { from, width, use } of streams)
      for (let k = 0; k < use; k++) points[at++] = from?.[i * width + k] ?? (use === 4 && k === 3 ? 1 : 0)
  }
  return { points, faces: Uint32Array.from(values(model, part.indices, true)) }
}
/** How much each corner of a clear thing hides of what lies behind it, as tools/plated wrote it, and the average. */
const CLEAR = z.looseObject({ clear: z.literal(1) })
export function hiddenOf(model: Model, { material, attributes: { COLOR_0 } }: Part) {
  if (!CLEAR.safeParse(material.extras).success) return null
  if (COLOR_0 === undefined) throw new Error('Missing colours')
  const all = values(model, COLOR_0)
  const own = Float32Array.from({ length: all.length / 4 }, (_, i) => all[i * 4 + 3] ?? 1)
  return { values: own, mean: own.reduce((sum, v) => sum + v, 0) / Math.max(1, own.length) }
}
/** Which pictures a part wears for its colour, its shine and its bumps, by their place in the file. */
export function picturesOf({ doc }: Model, { material }: Part) {
  const look = material.pbrMetallicRoughness
  const image = (at?: { index: number }) => at && doc.textures?.[at.index]?.source
  // Not named in the schema: that would move it in the file, and change every kept model.
  const shine = texture.optional().parse(look?.metallicRoughnessTexture)
  const bumps = texture.optional().parse(material.normalTexture)
  return { colour: image(look?.baseColorTexture), shine: image(shine), bumps: image(bumps) }
}
/** Reads one picture of a model, or puts another in its place. */
export const repaint = {
  read({ doc, bin }: Model, image: number) {
    const view = doc.bufferViews[doc.images?.[image]?.bufferView ?? -1]
    if (!view) throw new Error('Missing picture')
    const start = view.byteOffset ?? 0
    return bin.subarray(start, start + view.byteLength)
  },
  write(model: Model, image: number, jpeg: Buffer) {
    const found = model.doc.images?.[image]
    if (!found) throw new Error('Missing picture')
    // The old one stays behind in the working copy, and `close` leaves it out.
    const start = Math.ceil(model.bin.length / 4) * 4
    model.bin = Buffer.concat([model.bin, Buffer.alloc(start - model.bin.length), jpeg])
    found.mimeType = 'image/jpeg'
    found.bufferView =
      model.doc.bufferViews.push({ buffer: 0, byteOffset: start, byteLength: jpeg.length }) - 1
  },
}
/** Average colour of a part's texture in linear light, for the light it throws on its neighbours. */
export async function paintOf({ doc, bin }: Model, part: Part): Promise<[number, number, number]> {
  const at = part.material.pbrMetallicRoughness?.baseColorTexture?.index
  const image = at === undefined ? undefined : doc.images?.[doc.textures?.[at]?.source ?? -1]
  const view = image && doc.bufferViews[image.bufferView]
  if (!view) return [1, 1, 1]
  const start = view.byteOffset ?? 0
  const { channels } = await sharp(bin.subarray(start, start + view.byteLength)).stats()
  const linear = (n: number) => {
    const c = (channels[n]?.mean ?? 255) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return [linear(0), linear(1), linear(2)]
}
const pick = ({ points }: Finished, from: number, width: number) => {
  const count = points.length / RETURNED
  const result = new Float32Array(count * width)
  for (let i = 0; i < count; i++)
    for (let k = 0; k < width; k++) result[i * width + k] = points[i * RETURNED + from + k] ?? 0
  return result
}
/** The shadow a food leaves on the table, for the viewer to lay under it. */
export type Shade = { size: number; span: number; values: Float32Array }
/** Light left in the deepest fold. The room still reaches in, so it never goes black. */
const DARKEST = 0.2
/**
 * Writes finished meshes back, keeping the names, materials and pictures of the original.
 * `dim` mixes the shade into the colour, for foods without a map of their own for it.
 */
export function close(
  model: Model,
  meshes: Finished[],
  extras: Record<string, unknown>,
  under: Shade,
  dim: boolean,
) {
  const doc = structuredClone(model.doc)
  const chunks: Buffer[] = []
  let size = 0
  doc.accessors = []
  const views = doc.bufferViews
  doc.bufferViews = []
  const view = (bytes: Buffer, target?: number) => {
    const pad = Buffer.alloc((4 - (bytes.length % 4)) % 4)
    chunks.push(bytes, pad)
    size += bytes.length + pad.length
    return (
      doc.bufferViews.push({
        buffer: 0,
        byteOffset: size - bytes.length - pad.length,
        byteLength: bytes.length,
        ...(target && { target }),
      }) - 1
    )
  }
  for (const image of doc.images ?? []) {
    const old = views[image.bufferView]
    if (!old) throw new Error('Missing picture')
    image.bufferView = view(model.bin.subarray(old.byteOffset ?? 0, (old.byteOffset ?? 0) + old.byteLength))
  }
  const add = (data: Float32Array | Uint16Array | Uint32Array, type: keyof typeof WIDTH, rest: object = {}) =>
    doc.accessors.push({
      bufferView: view(
        Buffer.from(data.buffer, data.byteOffset, data.byteLength),
        type === 'SCALAR' ? 34963 : 34962,
      ),
      componentType: data instanceof Float32Array ? 5126 : data instanceof Uint16Array ? 5123 : 5125,
      count: data.length / WIDTH[type],
      type,
      ...rest,
    }) - 1
  const share = (data: Float32Array) =>
    Uint16Array.from(data, (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535))
  let next = 0
  for (const mesh of doc.meshes)
    for (const part of mesh.primitives) {
      const done = meshes[next++]
      if (!done) throw new Error('Missing finished mesh')
      const count = done.points.length / RETURNED
      const places = pick(done, 0, 3).map((v) => v / SCALE)
      const low = [Infinity, Infinity, Infinity]
      const high = [-Infinity, -Infinity, -Infinity]
      places.forEach((v, i) => {
        low[i % 3] = Math.min(low[i % 3] ?? v, v)
        high[i % 3] = Math.max(high[i % 3] ?? v, v)
      })
      const color = pick(done, 6, 3)
      const through = pick(done, 16, 1)
      const rgba = new Float32Array(count * 4)
      const open = dim ? pick(done, 15, 1) : null
      // Opaque food has no use for alpha, so it carries how much light the food blocks.
      for (let i = 0; i < count; i++) {
        for (let k = 0; k < 3; k++)
          rgba[i * 4 + k] = (color[i * 3 + k] ?? 0) * (open ? DARKEST + (1 - DARKEST) * (open[i] ?? 1) : 1)
        rgba[i * 4 + 3] = 1 - (through[i] ?? 0)
      }
      const old = part.attributes
      const attributes: Record<string, number> = {
        POSITION: add(places, 'VEC3', { min: low, max: high }),
        NORMAL: add(pick(done, 3, 3), 'VEC3'),
        COLOR_0: add(share(rgba), 'VEC4', { normalized: true }),
      }
      const shade = doc.materials[part.material]?.occlusionTexture
      const textured = !shade || shade.texCoord === 1
      if (textured && old.TEXCOORD_0 !== undefined) attributes.TEXCOORD_0 = add(pick(done, 9, 2), 'VEC2')
      if (old.TANGENT !== undefined) attributes.TANGENT = add(pick(done, 11, 4), 'VEC4')
      if (shade) {
        const ramp = new Float32Array(count * 2)
        pick(done, 15, 1).forEach((v, i) => {
          ramp[i * 2] = (0.5 + 255 * v) / 256
          ramp[i * 2 + 1] = 0.5
        })
        attributes[shade.texCoord === 1 ? 'TEXCOORD_1' : 'TEXCOORD_0'] = add(share(ramp), 'VEC2', {
          normalized: true,
        })
      }
      part.attributes = attributes
      part.indices = add(count < 65535 ? Uint16Array.from(done.faces) : done.faces, 'SCALAR')
    }
  doc.buffers = [{ byteLength: size }]
  doc.asset.extras = extras
  const [node] = doc.nodes
  if (node) {
    const bytes = Buffer.from(
      Uint8Array.from(under.values, (v) => Math.round(255 * Math.min(1, Math.max(0, v)))),
    )
    node.extras = { shade: { size: under.size, span: under.span, data: bytes.toString('base64') } }
  }
  return encodeGlb(doc, Buffer.concat(chunks))
}
