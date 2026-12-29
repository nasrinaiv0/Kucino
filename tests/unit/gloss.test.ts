import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import sharp from 'sharp'
import { compile, moisten } from '../../tools/forge/engine.ts'
import { finish } from '../../tools/forge/finish.ts'
import { servings } from '../../tools/forge/gloss.ts'
import { compile as pack } from '../../tools/pack.ts'
import { encodeGlb, parseGlb } from '../../tools/validate.ts'

const SIZE = 64
const SAUCE = [170, 40, 16] as const
const RICE = [238, 236, 230] as const
type Json = {
  materials: { name: string; extras?: Record<string, unknown> }[]
  asset: { extras?: { spill?: { kind: string; colors: string[] } | null } }
}
let tool = ''
before(async () => {
  tool = await compile()
})
/** Left half red and smooth, right half pale and grainy. */
const picture = () =>
  Uint8Array.from({ length: SIZE * SIZE * 3 }, (_, i) => {
    const at = Math.floor(i / 3)
    const [x, y] = [at % SIZE, Math.floor(at / SIZE)]
    if (x < SIZE / 2) return SAUCE[i % 3] ?? 0
    return Math.max(0, (RICE[i % 3] ?? 0) - (((x >> 1) + (y >> 1)) % 2 ? 34 : 0))
  })

/** One flat square of food, with the pictures and names that tools/plated/make.py writes. */
async function square(extras?: Record<string, unknown>) {
  const side = 9
  const spots = Array.from({ length: side * side }, (_, i) => [
    (i % side) / (side - 1),
    Math.floor(i / side) / (side - 1),
  ])
  const faces = spots.flatMap(([x = 0, y = 0], i) =>
    x < 1 && y < 1 ? [i, i + side, i + 1, i + 1, i + side, i + side + 1] : [],
  )
  const jpeg = (data: Uint8Array) =>
    sharp(data, { raw: { width: SIZE, height: SIZE, channels: 3 } })
      .jpeg({ quality: 95 })
      .toBuffer()
  const floats = (each: (x: number, y: number) => number[]) =>
    Buffer.from(Float32Array.from(spots.flatMap(([x = 0, y = 0]) => each(x, y))).buffer)
  const shine = Uint8Array.from({ length: SIZE * SIZE * 3 }, (_, i) => [255, 90, 0][i % 3] ?? 0)
  const blocks: [Buffer, string?, number?, object?][] = [
    [floats((x, y) => [x * 0.1, 0.01, y * 0.1]), 'VEC3', 5126, { min: [0, 0.01, 0], max: [0.1, 0.01, 0.1] }],
    [floats(() => [0, 1, 0]), 'VEC3', 5126],
    [floats(() => [1, 1, 1, 1]), 'VEC4', 5126],
    [floats((x, y) => [x, y]), 'VEC2', 5126],
    [Buffer.from(Uint16Array.from(faces).buffer), 'SCALAR', 5123],
    [await jpeg(picture())],
    [await jpeg(shine)],
  ]
  let size = 0
  const bufferViews = blocks.map(([bytes]) => {
    const view = { buffer: 0, byteOffset: size, byteLength: bytes.length }
    size += Math.ceil(bytes.length / 4) * 4
    return view
  })
  const accessors = blocks.flatMap(([, type, componentType, rest], bufferView) =>
    type
      ? [{ bufferView, componentType, type, count: type === 'SCALAR' ? faces.length : spots.length, ...rest }]
      : [],
  )
  const bin = Buffer.concat(blocks.flatMap(([b]) => [b, Buffer.alloc((4 - (b.length % 4)) % 4)]))
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'food_bed', mesh: 0 }],
    meshes: [
      {
        primitives: [
          { attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2, TEXCOORD_0: 3 }, indices: 4, material: 0 },
        ],
      },
    ],
    materials: [
      {
        name: 'Pictured soup',
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicRoughnessTexture: { index: 1 },
          metallicFactor: 0,
        },
        ...(extras && { extras }),
      },
    ],
    textures: [{ source: 0 }, { source: 1 }],
    images: [5, 6].map((bufferView) => ({ bufferView, mimeType: 'image/jpeg' })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: size }],
  }
  return encodeGlb(json, bin)
}

test('sauce is wet and rice stays dry, and the vessel is left alone', async () => {
  const colours = picture()
  const spots = new Uint8Array(SIZE * SIZE * 4)
  for (let i = 0; i < SIZE * SIZE; i++) spots.set([...colours.subarray(i * 3, i * 3 + 3), 90], i * 4)
  const food = new Uint8Array(SIZE * SIZE).fill(255)
  food.fill(0, 0, SIZE * 4)
  const done = await moisten(tool, { size: SIZE, wet: 0.9, spots, food })
  const [sauce, rice, vessel] = [32 * SIZE + 12, 32 * SIZE + 50, SIZE + 12].map((i) => [
    ...done.subarray(i * 3, i * 3 + 3),
  ])
  assert.ok((sauce?.[0] ?? 0) > 2 * (rice?.[0] ?? 255), `film ${sauce} against ${rice}`)
  assert.ok((sauce?.[1] ?? 255) < (rice?.[1] ?? 0), 'and smoother')
  assert.deepEqual(vessel, [0, 90, 0])
  assert.deepEqual(await moisten(tool, { size: SIZE, wet: 0.9, spots, food }), done, 'the same every time')
  await assert.rejects(moisten(tool, { size: SIZE, wet: 2, spots, food }), /Forge failed/)
})
test('marks on a food go with it through the forge and the packing', async () => {
  for (const marks of [undefined, { laid: 1 }]) {
    const source = await square(marks)
    const plan = { wet: 0.9, spills: 'sauce' } as const
    const { full, lite } = await pack(await finish(tool, 'plated/square', source, plan), 'cooked')
    for (const { bytes } of [full, lite]) {
      const { materials } = parseGlb(bytes).json as unknown as Json
      assert.deepEqual(materials[0]?.extras, { ...marks, moist: 1 })
    }
  }
})
test('what spills has the colour of the sauce', async () => {
  const json = parseGlb(await finish(tool, 'plated/square', await square(), { spills: 'sauce' }))
    .json as unknown as Json
  const [colour = ''] = json.asset.extras?.spill?.colors ?? []
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16))
  assert.ok(Math.hypot(r - SAUCE[0], g - SAUCE[1], b - SAUCE[2]) < 25, colour)
  const none = await finish(tool, 'plated/square', await square(), { spills: 'nothing' })
  assert.equal((parseGlb(none).json as unknown as Json).asset.extras?.spill, null)
})
test('a dish without a recipe names what it needs', async () => {
  for (const [dish, plan] of Object.entries(await servings())) {
    assert.ok(plan.wet !== undefined && plan.spills, `${dish} has no "wet" or "spills"`)
  }
})
