import { pack } from 'gltfpack'
import sharp from 'sharp'
import { z } from 'zod'
import { encodeGlb, type Kind, parseGlb, validateUpload } from './validate.ts'

/** Small phones get this share of a model, and never more than this many triangles. */
const LITE = { share: 0.43, most: 42_000 }

type AuthoringFile = Awaited<ReturnType<typeof validateUpload>>
async function mip({ doc, bin }: AuthoringFile) {
  const copy = structuredClone(doc)
  const parts: Buffer[] = []
  let offset = 0,
    texels = 0
  for (const [index, view] of copy.bufferViews.entries()) {
    const start = view.byteOffset ?? 0
    const image = copy.images?.find((i) => i.bufferView === index)
    let bytes = bin.subarray(start, start + view.byteLength)
    if (image) {
      const raster = sharp(bytes, { limitInputPixels: 1024 ** 2 }).resize({
        width: 512,
        height: 512,
        fit: 'inside',
        withoutEnlargement: true,
      })
      const encoded = await (image.mimeType === 'image/png'
        ? raster.png()
        : raster.jpeg({ quality: 88, chromaSubsampling: '4:4:4' })
      ).toBuffer({ resolveWithObject: true })
      bytes = encoded.data
      texels += encoded.info.width * encoded.info.height
    }
    view.byteOffset = offset
    view.byteLength = bytes.byteLength
    const pad = (4 - (bytes.byteLength % 4)) % 4
    parts.push(bytes, Buffer.alloc(pad))
    offset += bytes.byteLength + pad
  }
  copy.buffers = [{ byteLength: offset }]
  return { data: encodeGlb(copy, Buffer.concat(parts)), texels }
}
const packed = z.object({
  extensionsRequired: z.array(
    z.enum(['EXT_meshopt_compression', 'KHR_mesh_quantization', 'KHR_texture_transform']),
  ),
  nodes: z.array(z.object({ name: z.string() })),
  materials: z.array(z.object({ name: z.string() })),
  meshes: z.array(z.object({ primitives: z.array(z.object({ indices: z.number() })) })),
  accessors: z.array(z.object({ count: z.number() })),
})
async function optimize(data: Buffer, texels: number, share: number) {
  let bytes: Buffer | undefined
  function output(path: string, value: Uint8Array) {
    if (path !== 'packed.glb') throw new Error('Unexpected output')
    bytes = Buffer.from(value)
  }
  await pack(
    [
      '-i',
      'input.glb',
      '-o',
      'packed.glb',
      '-cc',
      '-vpf',
      '-vtf',
      '-kn',
      '-km',
      '-ke',
      ...(share < 1 ? ['-si', share.toFixed(3), '-se', '0.026'] : []),
    ],
    {
      read(path) {
        if (path !== 'input.glb') throw new Error('External resources are disabled')
        return data
      },
      write: output,
    },
  )
  if (!bytes) throw new Error('No packed model')
  const result = packed.parse(parseGlb(bytes).json)
  const parts = result.meshes.flatMap((m) => m.primitives)
  const triangles = parts.reduce((n, p) => n + (result.accessors[p.indices]?.count ?? NaN) / 3, 0)
  if (
    !Number.isInteger(triangles) ||
    triangles < 1 ||
    !result.extensionsRequired.includes('EXT_meshopt_compression')
  )
    throw new Error('Invalid packed geometry')
  return {
    bytes,
    texels,
    triangles,
    draws: parts.length,
    nodes: result.nodes.map((n) => n.name),
    materials: result.materials.map((m) => m.name),
  }
}
export async function compile(data: Buffer, kind: Kind) {
  const source = await validateUpload(data, kind)
  const lower = await mip(source)
  const full = await optimize(data, source.texels, 1)
  const lite = await optimize(lower.data, lower.texels, Math.min(LITE.share, LITE.most / source.triangles))
  for (const model of [full, lite]) {
    if (source.doc.nodes.some((n) => !model.nodes.includes(n.name)) || model.triangles > source.triangles)
      throw new Error('Lost an authored node or exceeded the source geometry')
  }
  return { full, lite, warnings: source.warnings }
}
