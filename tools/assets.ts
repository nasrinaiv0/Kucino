import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import type { Packed } from '../packages/contracts/scene.ts'
import { slug } from '../packages/domain/catalog.ts'
import { compile } from './pack.ts'
import { maxBytes } from './validate.ts'

const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const dest = 'build/library'
export async function prepareAssets() {
  await mkdir(dest, { recursive: true })
  const index: Record<string, Packed> = {}
  const algorithm = hash(
    Buffer.concat(
      await Promise.all(['tools/pack.ts', 'tools/validate.ts', 'package-lock.json'].map((p) => readFile(p))),
    ),
  )
  let misses = 0
  for (const kind of ['cooked', 'raw'] as const) {
    const dir = `content/${kind}`
    for (const file of (await readdir(dir)).sort()) {
      if (!file.endsWith('.glb')) continue
      const id = slug.parse(file.slice(0, -4))
      const handle = await open(`${dir}/${file}`, constants.O_RDONLY | constants.O_NOFOLLOW)
      let bytes: Buffer
      try {
        const info = await handle.stat()
        if (!info.isFile() || info.size > maxBytes[kind]) throw new Error(`Unacceptable model ${file}`)
        bytes = await handle.readFile()
      } finally {
        await handle.close()
      }
      const key = `${kind}/${id}`,
        source = hash(bytes),
        cachePath = `${dest}/${source}-${algorithm}.json`
      try {
        const record: Packed = JSON.parse(await readFile(cachePath, 'utf8'))
        for (const part of [record.lite, record.full]) {
          if (
            !/^[a-f0-9]{64}$/.test(part.sha256) ||
            part.bytes !== (await stat(`${dest}/${part.sha256}`)).size ||
            hash(await readFile(`${dest}/${part.sha256}`)) !== part.sha256
          )
            throw new Error('Repack corrupt output')
        }
        if (record.source !== source) throw new Error('Source changed')
        index[key] = record
        continue
      } catch {
        /* Cold or invalid build cache. Only original source assets enter the importer. */
      }
      try {
        const result = await compile(bytes, kind)
        const save = async ({ bytes: blob, ...stats }: typeof result.full) => {
          const sha256 = hash(blob)
          await writeFile(`${dest}/${sha256}`, blob)
          return { ...stats, bytes: blob.length, sha256 }
        }
        const record = { source, full: await save(result.full), lite: await save(result.lite) }
        await writeFile(cachePath, JSON.stringify(record))
        index[key] = record
        console.log(
          key,
          record.full.triangles,
          '→',
          record.lite.triangles,
          'triangles,',
          record.full.bytes,
          '→',
          record.lite.bytes,
          'bytes,',
          result.warnings,
          'validator warnings',
        )
        misses++
      } catch (error) {
        throw new Error(`Import failed for ${key}`, { cause: error })
      }
    }
  }
  await writeFile(`${dest}/index.json`, JSON.stringify(index, null, 2))
  console.log(Object.keys(index).length, 'models validated,', misses, 'rebuilt')
}
if (import.meta.main) await prepareAssets()
