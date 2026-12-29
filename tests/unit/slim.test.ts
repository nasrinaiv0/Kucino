import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { compile } from '../../tools/pack.ts'
import { slim } from '../../tools/slim.ts'
import { encodeGlb, parseGlb, validateUpload } from '../../tools/validate.ts'

/** A square of cloth, a tile's width across, with as many squares along its sides. `high` lifts its middle. */
function cloth(squares: number, high: number) {
  const [places, normals, colours, pictured]: number[][] = [[], [], [], []]
  const faces: number[] = []
  for (let i = 0; i <= squares; i++)
    for (let j = 0; j <= squares; j++) {
      const [u, v] = [i / squares, j / squares]
      places?.push(u * 0.2 - 0.1, high * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), v * 0.2 - 0.1)
      normals?.push(0, 1, 0)
      colours?.push(1, 1, 1, 1)
      pictured?.push(u, v)
      if (i === squares || j === squares) continue
      const at = i * (squares + 1) + j
      faces.push(at, at + 1, at + squares + 1, at + 1, at + squares + 2, at + squares + 1)
    }
  return { places, normals, colours, pictured, faces }
}
/** Both cloths wear the same picture, like the pieces cut from one photograph. */
async function dish() {
  const dots = Buffer.from(Array.from({ length: 1024 ** 2 * 3 }, (_, i) => (i * 7919) % 251))
  const jpeg = await sharp(dots, { raw: { width: 1024, height: 1024, channels: 3 } })
    .jpeg({ quality: 95 })
    .toBuffer()
  const chunks: Buffer[] = [jpeg, Buffer.alloc((4 - (jpeg.length % 4)) % 4)]
  let size = chunks.reduce((sum, { length }) => sum + length, 0)
  const bufferViews: object[] = [{ buffer: 0, byteOffset: 0, byteLength: jpeg.length }]
  const accessors: object[] = []
  const add = (data: Float32Array | Uint32Array, type: string, count: number, more = {}) => {
    const bytes = Buffer.from(data.buffer)
    const target = type === 'SCALAR' ? 34963 : 34962
    chunks.push(bytes)
    bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, target })
    size += bytes.length
    const componentType = data instanceof Float32Array ? 5126 : 5125
    return accessors.push({ bufferView: bufferViews.length - 1, componentType, count, type, ...more }) - 1
  }
  const primitive = (squares: number, high: number, material: number) => {
    const { places = [], normals = [], colours = [], pictured = [], faces } = cloth(squares, high)
    const count = places.length / 3
    const heights = places.filter((_, i) => i % 3 === 1)
    const box = { min: [-0.1, Math.min(...heights), -0.1], max: [0.1, Math.max(...heights), 0.1] }
    const attributes = {
      POSITION: add(Float32Array.from(places), 'VEC3', count, box),
      NORMAL: add(Float32Array.from(normals), 'VEC3', count),
      COLOR_0: add(Float32Array.from(colours), 'VEC4', count),
      TEXCOORD_0: add(Float32Array.from(pictured), 'VEC2', count),
    }
    return { attributes, indices: add(Uint32Array.from(faces), 'SCALAR', faces.length), material }
  }
  const meshes = [
    { primitives: [primitive(60, 0, 0)] },
    { primitives: Array.from({ length: 6 }, () => primitive(40, 0.02, 1)) },
  ]
  const skin = { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }
  const doc = {
    asset: { version: '2.0', extras: { forge: 1 } },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { name: 'vessel', mesh: 0 },
      { name: 'food_meat', mesh: 1 },
    ],
    meshes,
    materials: [
      { name: 'Glazed inside', ...skin },
      { name: 'Pictured pieces', ...skin, extras: { moist: 1, laid: 1 } },
    ],
    textures: [{ source: 0 }],
    images: [{ bufferView: 0, mimeType: 'image/jpeg' }],
    ...{ accessors, bufferViews, buffers: [{ byteLength: size }] },
  }
  return encodeGlb(doc, Buffer.concat(chunks))
}

test('a dish loses the triangles nobody sees, and keeps its size, its names and its words', async () => {
  const source = await dish()
  const before = await validateUpload(source, 'cooked')
  const after = await validateUpload(await slim(source), 'cooked')
  assert.ok(after.triangles < before.triangles / 2, `${after.triangles} of ${before.triangles}`)
  assert.deepEqual(
    after.doc.nodes.map(({ name }) => name),
    ['vessel', 'food_meat'],
  )
  assert.deepEqual(after.doc.materials, before.doc.materials)
  assert.deepEqual(after.doc.asset.extras, { forge: 1 })
  const heights = after.doc.accessors.flatMap(({ max }) => (Array.isArray(max) ? [Number(max[1])] : []))
  assert.equal(heights.length, 7)
  // A tenth of a millimetre is what a surface may move.
  assert.ok(Math.abs(Math.max(...heights) - 0.02) < 0.0002, String(heights))
})
test('the light model of such a dish keeps the photograph its pieces share at full size', async () => {
  const thin = await slim(await dish())
  const sides = async (shared: boolean) => {
    const { lite, full } = await compile(thin, 'cooked', shared)
    assert.ok(lite.triangles < full.triangles)
    return Math.sqrt(lite.texels)
  }
  assert.equal(await sides(true), 1024)
  assert.equal(await sides(false), 512)
})
test('slimming twice the same dish gives the same bytes', async () => {
  const source = await dish()
  const [first, second] = [await slim(source), await slim(source)]
  assert.ok(first.equals(second))
  assert.ok(parseGlb(first).bin.length < parseGlb(source).bin.length)
})
test('a dish with too many triangles is thinned further, and one that cannot be is refused', async () => {
  const source = await dish()
  const count = async (model: Buffer) => (await validateUpload(model, 'cooked')).triangles
  const usual = await count(await slim(source))
  assert.ok((await count(await slim(source, usual - 1))) < usual)
  await assert.rejects(slim(source, 1), /Still more than 1 triangles/)
})
