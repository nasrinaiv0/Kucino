import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { encodeGlb, parseGlb, validateUpload } from '../../tools/validate.ts'

const original = readFileSync('content/raw/soy.glb')
test('only self-contained, bounded and decodable GLBs enter the packing tool', async () => {
  const result = await validateUpload(original, 'raw')
  assert(result.triangles > 100 && result.draws > 0 && result.texels > 0)
  const { json, bin } = parseGlb(original)
  for (const invalid of [
    original.subarray(0, 8),
    original.subarray(0, -1),
    Buffer.alloc(3 * 1024 * 1024 + 1),
    encodeGlb({ ...json, images: [{ uri: 'https://foreign.invalid/texture.png' }] }, bin),
    encodeGlb({ ...json, extensionsUsed: ['KHR_draco_mesh_compression'] }, bin),
    encodeGlb({ ...json, buffers: [{ byteLength: bin.length, uri: 'file:///example' }] }, bin),
    encodeGlb({ ...json, nodes: [{ name: 'repeat', mesh: 0, children: [0] }] }, bin),
    encodeGlb({ ...json, accessors: [{ count: 1e9 }] }, bin),
    encodeGlb({ ...json, scenes: [{ nodes: Array(50).fill(0) }] }, bin),
    encodeGlb({ ...json, asset: { version: '1.0' } }, bin),
    encodeGlb(json, Buffer.alloc(bin.length)),
  ])
    await assert.rejects(validateUpload(invalid, 'raw'))
})
