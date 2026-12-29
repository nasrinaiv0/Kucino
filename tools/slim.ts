// Takes out of a finished dish what no eye finds on a phone, before it is packed: triangles that
// move its surface by less than a tenth of a millimetre, and the finest dots of its pictures.
import { MeshoptSimplifier as simplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { z } from 'zod'
import { mend } from './mend.ts'
import { encodeGlb, parseGlb } from './validate.ts'

/** How far a surface may move, in metres. A dish is as wide as the screen, where this is half a dot. */
const ERROR = 0.0001
/** What a phone can turn without a stutter, a little under what `validate.ts` lets pass. */
const MOST = 138_000
/** A dish of many small pieces is thinned a little further, only as far as it must be. */
const COARSER = [1, 1.25, 1.6, 2, 2.5, 3] as const
/**
 * The share of that for smooth things, and what a full turn of their light counts for. A vessel is
 * polished, so its mirrored lines break where a triangle is a little off. A soup or a leaf meets it.
 */
const SMOOTH: readonly (readonly [RegExp, share: number, turn: number])[] = [
  [/^glazed/i, 0.35, 0.1],
  [/soup|leaf/i, 0.35, 0.005],
]
/** Food has a grain of its own, painted on, that hides far more. */
const ROUGH = [/./, 1, 0.0008] as const
/** What a full change of each value counts for, as if the surface had moved so many metres. */
const WEIGHTS = {
  TEXCOORD_0: { width: 2, weight: 0.006 },
  COLOR_0: { width: 4, weight: 0.003 },
  TEXCOORD_1: { width: 2, weight: 0.003 },
} as const
/** The longest side of each kind of picture. The shine of a dish is soft already. */
const SIDE = { colour: 1024, bumps: 720, shine: 512 } as const
const QUALITY = 80

const index = z.int().nonnegative()
const texture = z.looseObject({ index })
const document = z.looseObject({
  meshes: z.array(
    z.looseObject({
      primitives: z.array(
        z.looseObject({ attributes: z.record(z.string(), index), indices: index, material: index }),
      ),
    }),
  ),
  materials: z.array(
    z.looseObject({
      name: z.string(),
      normalTexture: texture.optional(),
      pbrMetallicRoughness: z.looseObject({
        baseColorTexture: texture.optional(),
        metallicRoughnessTexture: texture.optional(),
      }),
    }),
  ),
  textures: z.array(z.looseObject({ source: index })).default([]),
  images: z.array(z.looseObject({ bufferView: index, mimeType: z.string() })).default([]),
  accessors: z.array(
    z.looseObject({
      bufferView: index,
      componentType: z.union([z.literal(5123), z.literal(5125), z.literal(5126)]),
      count: index,
      type: z.enum(['SCALAR', 'VEC2', 'VEC3', 'VEC4']),
      normalized: z.boolean().optional(),
    }),
  ),
  bufferViews: z.array(z.looseObject({ byteOffset: index.optional(), byteLength: index })),
})
type Document = z.infer<typeof document>
type Values = Float32Array | Uint32Array | Uint16Array
const KINDS = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const

/** Which pictures are colour, bumps or shine. Any other, such as the ramp of shade, is left alone. */
function kindsOf({ materials, textures }: Document) {
  const kinds = new Map<number, keyof typeof SIDE>()
  for (const { normalTexture, pbrMetallicRoughness: skin } of materials)
    for (const [kind, from] of [
      ['colour', skin.baseColorTexture],
      ['bumps', normalTexture],
      ['shine', skin.metallicRoughnessTexture],
    ] as const) {
      const image = from && textures[from.index]?.source
      if (image !== undefined) kinds.set(image, kind)
    }
  return kinds
}
async function redraw(bytes: Buffer, kind: keyof typeof SIDE) {
  const side = SIDE[kind]
  const next = await sharp(bytes)
    .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: QUALITY, mozjpeg: true, chromaSubsampling: kind === 'colour' ? '4:2:0' : '4:4:4' })
    .toBuffer()
  return next.length < bytes.length ? next : bytes
}
/** The corners that are left, three to a triangle. */
function fewer(name: string, faces: Uint32Array, streams: ReadonlyMap<string, Values>, coarser: number) {
  const places = streams.get('POSITION')
  if (!(places instanceof Float32Array)) throw new Error('Incomplete mesh')
  const [, share, turn] = SMOOTH.find(([pattern]) => pattern.test(name)) ?? ROUGH
  const wanted = Object.entries({ NORMAL: { width: 3, weight: turn }, ...WEIGHTS })
  const kept = wanted.flatMap(([key, one]) => {
    const values = streams.get(key)
    return values ? [{ ...one, values, full: values instanceof Uint16Array ? 65535 : 1 }] : []
  })
  const width = kept.reduce((sum, one) => sum + one.width, 0)
  const count = places.length / 3
  const all = new Float32Array(count * width)
  for (let i = 0, at = 0; i < count; i++)
    for (const { values, width, full } of kept)
      for (let k = 0; k < width; k++) all[at++] = (values[i * width + k] ?? 0) / full
  // The weights are given in metres, and wanted as shares of the size of the mesh.
  const size = simplifier.getScale(places, 3)
  const weights = kept.flatMap(({ width, weight }) => Array<number>(width).fill(weight / size))
  const limit = ERROR * share * coarser
  return simplifier.simplifyWithAttributes(faces, places, 3, all, width, weights, null, 0, limit, [
    'ErrorAbsolute',
  ])[0]
}
/** Takes and gives a whole model, not yet packed. */
export async function slim(source: Buffer, most = MOST) {
  await simplifier.ready
  for (const coarser of COARSER) {
    const { model, triangles } = await thinner(source, coarser)
    if (triangles <= most) return model
  }
  throw new Error(`Still more than ${most} triangles: leave out what nobody sees`)
}
async function thinner(source: Buffer, coarser: number) {
  let triangles = 0
  const { json, bin } = parseGlb(source)
  const doc = document.parse(json)
  const { accessors, bufferViews } = doc
  doc.accessors = []
  doc.bufferViews = []
  const chunks: Buffer[] = []
  let size = 0
  const bytesAt = (view: number) => {
    const { byteOffset = 0, byteLength = 0 } = bufferViews[view] ?? {}
    return bin.subarray(byteOffset, byteOffset + byteLength)
  }
  const keep = (bytes: Buffer, target?: number) => {
    const pad = Buffer.alloc((4 - (bytes.length % 4)) % 4)
    chunks.push(bytes, pad)
    const view = { buffer: 0, byteOffset: size, byteLength: bytes.length, ...(target && { target }) }
    size += bytes.length + pad.length
    return doc.bufferViews.push(view) - 1
  }
  const kinds = kindsOf(doc)
  for (const [i, image] of doc.images.entries()) {
    const kind = image.mimeType === 'image/jpeg' ? kinds.get(i) : undefined
    const bytes = bytesAt(image.bufferView)
    image.bufferView = keep(kind ? await redraw(bytes, kind) : bytes)
  }
  const read = (at: number) => {
    const entry = accessors[at]
    if (!entry) throw new Error('Missing values')
    const bytes = bytesAt(entry.bufferView)
    // A copy, because numbers must start at a whole step.
    return { entry, values: new KINDS[entry.componentType](new Uint8Array(bytes).buffer) }
  }
  const raw = ({ buffer, byteOffset, byteLength }: Values) => Buffer.from(buffer, byteOffset, byteLength)
  for (const part of doc.meshes.flatMap(({ primitives }) => primitives)) {
    const streams = new Map(Object.entries(part.attributes).map(([key, at]) => [key, read(at)]))
    const faces = Uint32Array.from(read(part.indices).values)
    const values = new Map([...streams].map(([key, one]) => [key, one.values]))
    const left = fewer(doc.materials[part.material]?.name ?? '', faces, values, coarser)
    triangles += left.length / 3
    mend(faces, left, values)
    const [places, count] = simplifier.compactMesh(left)
    for (const [key, { entry, values }] of streams) {
      const width = values.length / entry.count
      const next = new KINDS[entry.componentType](count * width)
      places.forEach((to, from) => {
        if (to < count) for (let k = 0; k < width; k++) next[to * width + k] = values[from * width + k] ?? 0
      })
      const { min: _min, max: _max, ...rest } = entry
      const lines = [0, 1, 2].map((k) => Array.from({ length: count }, (_, i) => next[i * width + k] ?? 0))
      const box = key === 'POSITION' && {
        min: lines.map((line) => line.reduce((a, b) => Math.min(a, b))),
        max: lines.map((line) => line.reduce((a, b) => Math.max(a, b))),
      }
      part.attributes[key] =
        doc.accessors.push({ ...rest, ...box, bufferView: keep(raw(next), 34962), byteOffset: 0, count }) - 1
    }
    const small = count < 65535
    const corners = small ? Uint16Array.from(left) : left
    part.indices =
      doc.accessors.push({
        bufferView: keep(raw(corners), 34963),
        componentType: small ? 5123 : 5125,
        count: left.length,
        type: 'SCALAR',
      }) - 1
  }
  return { triangles, model: encodeGlb({ ...doc, buffers: [{ byteLength: size }] }, Buffer.concat(chunks)) }
}
