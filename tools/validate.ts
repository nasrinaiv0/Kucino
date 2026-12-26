import { validateBytes } from 'gltf-validator'
import sharp from 'sharp'
import { z } from 'zod'

// The only import surface is an offline build. No user supplied URL or filesystem resolver.
const number = z.int().nonnegative()
const glb = z.looseObject({
  asset: z.looseObject({ version: z.literal('2.0') }),
  scenes: z.array(z.looseObject({ nodes: z.array(number).max(64) })).length(1),
  nodes: z
    .array(z.looseObject({ mesh: number, name: z.string().min(1).max(96) }))
    .min(1)
    .max(64),
  meshes: z
    .array(
      z.looseObject({
        primitives: z
          .array(z.looseObject({ indices: number, mode: z.literal(4).optional(), material: number }))
          .min(1)
          .max(64),
      }),
    )
    .max(64),
  buffers: z.array(z.looseObject({ byteLength: number })).length(1),
  accessors: z.array(z.looseObject({ count: z.int().positive().max(420000), bufferView: number })).max(512),
  bufferViews: z
    .array(z.looseObject({ buffer: z.literal(0), byteOffset: number.optional(), byteLength: number }))
    .max(512),
  materials: z
    .array(z.looseObject({ name: z.string().min(1).max(96) }))
    .min(1)
    .max(64),
  images: z
    .array(z.looseObject({ bufferView: number, mimeType: z.enum(['image/png', 'image/jpeg']) }))
    .max(24)
    .optional(),
})
export const maxBytes = { cooked: 12 * 1024 ** 2, raw: 3 * 1024 ** 2 }
export type Kind = keyof typeof maxBytes
function requireValid(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(`Rejected GLB: ${reason}`)
}
export function parseGlb(data: Buffer) {
  requireValid(
    data.length >= 32 &&
      data.toString('ascii', 0, 4) === 'glTF' &&
      data.readUInt32LE(4) === 2 &&
      data.readUInt32LE(8) === data.length,
    'header',
  )
  const end = 20 + data.readUInt32LE(12)
  requireValid(
    end % 4 === 0 && end <= 512 * 1024 && end + 8 <= data.length && data.readUInt32LE(16) === 0x4e4f534a,
    'json chunk',
  )
  requireValid(
    data.readUInt32LE(end + 4) === 0x004e4942 &&
      data.readUInt32LE(end) === data.length - end - 8 &&
      data.length % 4 === 0,
    'binary chunk',
  )
  const json: unknown = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(data.subarray(20, end)))
  requireValid(json !== null && typeof json === 'object' && !Array.isArray(json), 'json')
  return { json: json as Record<string, unknown>, bin: data.subarray(end + 8) }
}
export function encodeGlb(json: unknown, bin: Buffer) {
  const bytes = Buffer.from(JSON.stringify(json)),
    end = 20 + Math.ceil(bytes.length / 4) * 4
  const result = Buffer.alloc(end + 8 + Math.ceil(bin.length / 4) * 4)
  result.write('glTF')
  for (const [offset, n] of [
    [4, 2],
    [8, result.length],
    [12, end - 20],
    [16, 0x4e4f534a],
    [end, result.length - end - 8],
    [end + 4, 0x004e4942],
  ] as const)
    result.writeUInt32LE(n, offset)
  bytes.copy(result, 20)
  result.fill(32, 20 + bytes.length, end)
  bin.copy(result, end + 8)
  return result
}
const forbidden = new Set([
  'uri',
  'extensions',
  'extensionsUsed',
  'extensionsRequired',
  'skins',
  'animations',
  'cameras',
  'targets',
  'sparse',
  'children',
  '__proto__',
  'prototype',
  'constructor',
])
function closed(value: unknown, depth = 0) {
  requireValid(depth <= 14, 'structure depth')
  if (value === null || typeof value !== 'object') return
  for (const [key, child] of Object.entries(value)) {
    requireValid(!forbidden.has(key), `unsupported property ${key}`)
    closed(child, depth + 1)
  }
}
export async function validateUpload(data: Buffer, kind: Kind) {
  requireValid(data.length <= maxBytes[kind], 'file size')
  const { json, bin } = parseGlb(data)
  closed(json)
  const doc = glb.parse(json)
  const { accessors, meshes, nodes, scenes, images, bufferViews } = doc
  const count = nodes.length
  requireValid(
    scenes[0]?.nodes.length === count &&
      new Set(scenes[0]?.nodes).size === count &&
      new Set(nodes.map((n) => n.name)).size === count,
    'independent unique nodes',
  )
  requireValid(
    meshes.length === count && new Set(nodes.map((n) => n.mesh)).size === count,
    'one mesh per component',
  )
  for (const view of bufferViews)
    requireValid((view.byteOffset ?? 0) + view.byteLength <= bin.byteLength, 'buffer range')
  let triangles = 0,
    draws = 0,
    texels = 0
  for (const mesh of meshes)
    for (const part of mesh.primitives) {
      const indices = accessors[part.indices]
      requireValid(indices && indices.count % 3 === 0, 'invalid indices')
      triangles += indices.count / 3
      draws++
    }
  const hero = kind === 'cooked'
  requireValid(
    triangles > 0 && triangles <= (hero ? 140000 : 25000) && draws <= (hero ? 64 : 16),
    'geometry budget',
  )
  requireValid(accessors.reduce((n, a) => n + a.count, 0) <= (hero ? 3000000 : 550000), 'attribute budget')
  for (const image of images ?? []) {
    const view = bufferViews[image.bufferView]
    requireValid(view, 'texture data')
    const start = view.byteOffset ?? 0,
      bytes = bin.subarray(start, start + view.byteLength)
    const decoder = sharp(bytes, { limitInputPixels: 1024 ** 2, failOn: 'warning' })
    const meta = await decoder.metadata()
    requireValid(
      meta.format === image.mimeType.slice(6) &&
        meta.width <= 1024 &&
        meta.height <= 1024 &&
        (meta.pages ?? 1) === 1,
      'texture format',
    )
    texels += meta.width * meta.height
    requireValid(texels <= (hero ? 10 : 2) * 1024 ** 2, 'texture budget')
    await decoder.raw().toBuffer()
  }
  // A reviewed core glTF subset goes through Khronos validation before the WASM packer.
  const result = await validateBytes(new Uint8Array(data), { format: 'glb', maxIssues: 256 })
  const errors = result.issues.messages.filter((m) => m.severity === 0)
  requireValid(
    !result.issues.numErrors && !result.issues.truncated,
    errors
      .slice(0, 3)
      .map((e) => e.message)
      .join(', ') || 'validator issue cap',
  )
  return { triangles, draws, texels, doc, bin, warnings: result.issues.numWarnings }
}
