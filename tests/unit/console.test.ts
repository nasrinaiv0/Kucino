import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { consoleServer } from '../../apps/console/server.ts'
import { Shelf } from '../../apps/console/shelf.ts'
import { photosFor } from '../../apps/mobile/gallery/photos.ts'
import { photoLibrary } from '../../tools/photos.ts'

const picture = (red: number, edge = 900) =>
  sharp({ create: { width: edge, height: edge, channels: 3, background: { r: red, g: 90, b: 60 } } })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'secret place' } })
    .toBuffer()

async function start(t: test.TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'console-'))
  const server = consoleServer({
    shelf: new Shelf(root, ['adobo', 'aglio']),
    key: 'key',
    names: { adobo: 'Chicken Adobo' },
    assets: { '/': { type: 'text/html', data: Buffer.from('hi') } },
    publish: async () => {},
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  t.after(async () => {
    server.close()
    await rm(root, { recursive: true })
  })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const origin = `http://127.0.0.1:${address.port}`
  const call = (path: string, init: RequestInit = {}) =>
    fetch(origin + path, { ...init, headers: { origin, 'x-console-key': 'key', ...init.headers } })
  const upload = (input: Buffer, more: Record<string, string> = {}, dish = 'adobo') => {
    const query = new URLSearchParams({
      author: 'Owner',
      title: 'Chicken Adobo',
      license: 'Own photo',
      rights: 'yes',
      ...more,
    })
    return call(`/api/photos/${dish}?${query}`, { method: 'POST', body: new Uint8Array(input) })
  }
  const arrange = (files: string[]) =>
    call('/api/photos/adobo', { method: 'PUT', body: JSON.stringify({ files }) })
  const files = async () => {
    const state = await (await call('/api/state')).json()
    return state.dishes[0].photos.map((p: { file: string }) => p.file) as string[]
  }
  return { root, origin, port: address.port, call, upload, arrange, files }
}

test('only the holder of the key, on this computer, from this page, gets in', async (t) => {
  const { origin, port, call } = await start(t)
  assert.equal((await fetch(`${origin}/api/state`)).status, 401)
  assert.equal((await call('/api/state', { headers: { 'x-console-key': 'guess' } })).status, 401)
  const foreign = await call('/api/publish', { method: 'POST', headers: { origin: 'https://example.org' } })
  assert.equal(foreign.status, 403)
  const rebound = await new Promise<number | undefined>((done) => {
    request({ port, host: '127.0.0.1', path: '/', headers: { host: 'example.org' } }, (res) => {
      res.resume()
      done(res.statusCode)
    }).end()
  })
  assert.equal(rebound, 403)
  assert.equal((await call('/photos/..%2Fmanifest.json')).status, 404)
})

test('an upload is re-encoded without camera data and passes the app build check', async (t) => {
  const { root, upload } = await start(t)
  assert.equal((await upload(await picture(200))).status, 200)
  const built = await photoLibrary(root, async (file) => `/${file}`)
  const [photo] = photosFor('adobo', built)
  assert.equal(photo?.source, null)
  assert.equal(photo?.license, 'Own photo')
  const saved = await readFile(join(root, photo?.src.slice(1).replace(/-[0-9a-f]{16}\.webp$/, '.webp') ?? ''))
  const data = await sharp(saved).metadata()
  assert.equal(data.format, 'webp')
  assert.equal(data.exif, undefined)
})

test('photos can be reordered, removed, restored and replaced', async (t) => {
  const { upload, arrange, files } = await start(t)
  await upload(await picture(10))
  await upload(await picture(120))
  const [first = '', second = ''] = await files()
  await arrange([second, first])
  assert.deepEqual(await files(), [second, first])
  await arrange([second])
  assert.deepEqual(await files(), [second])
  assert.equal((await arrange([second, first])).status, 200)
  assert.equal((await arrange(['adobo-never.webp'])).status, 409)
  await upload(await picture(240), { replace: second })
  const after = await files()
  assert.equal(after.length, 2)
  assert.ok(!after.includes(second))
  assert.equal(after[1], first)
})

test('unsuitable uploads are refused and leave nothing behind', async (t) => {
  const { upload, files } = await start(t)
  const good = await picture(30)
  assert.equal((await upload(Buffer.from('<svg onload=alert(1)>'))).status, 415)
  assert.equal((await upload(await picture(30, 200))).status, 422)
  assert.equal((await upload(good, { rights: 'no' })).status, 400)
  assert.equal((await upload(good, { license: 'CC BY-NC 4.0' })).status, 400)
  assert.equal((await upload(good, { license: 'CC BY 4.0' })).status, 400)
  assert.equal((await upload(good, { author: '' })).status, 400)
  assert.equal((await upload(good, {}, 'unknown')).status, 404)
  assert.deepEqual(await files(), [])
  await upload(good)
  assert.equal((await upload(good)).status, 409)
  assert.equal((await files()).length, 1)
})

test('uploads arriving together are all kept', async (t) => {
  const { upload, files } = await start(t)
  const made = await Promise.all([picture(20), picture(100), picture(180)])
  await Promise.all(made.map((input) => upload(input)))
  assert.equal((await files()).length, 3)
})
