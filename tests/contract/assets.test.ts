import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile } from '../../tools/pack.ts'
import { parseGlb } from '../../tools/validate.ts'

test('LOD reduces geometry without losing named nodes or physical materials', async () => {
  const source = readFileSync('content/raw/soy.glb')
  const result = await compile(source, 'raw')
  assert.ok(result.lite.triangles < result.full.triangles)
  assert.ok(result.full.bytes.length < source.length)
  for (const level of [result.lite, result.full]) {
    const { json } = parseGlb(level.bytes)
    assert.deepEqual(level.nodes, ['soy'])
    assert(level.materials.length >= 2)
    assert.deepEqual((json.extensionsRequired as string[]).includes('EXT_meshopt_compression'), true)
  }
})
