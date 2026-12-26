import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { request as open } from 'node:http'
import { test } from 'node:test'
import { app } from '../../apps/api/server.ts'

const HOST = 'kucino.example'
const version = 'wikibooks.4630209.1'
type Answer = { status: number; cookie: string; json: unknown }

/** A web host passes requests on over plain HTTP, with the name the person typed in Host. */
async function hosted(t: { after: (done: () => void) => void }) {
  const server = app({ db: ':memory:', hosts: [HOST] })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const at = server.address()
  assert(at && typeof at === 'object')
  return (path: string, method = 'GET', body?: object, headers: Record<string, string> = {}) =>
    new Promise<Answer>((resolve, reject) => {
      const sent = body ? JSON.stringify(body) : ''
      const asked = open({
        ...{ host: '127.0.0.1', port: at.port, path, method },
        headers: {
          ...{ host: HOST, origin: `https://${HOST}`, 'x-kucino': 'recipe' },
          ...(body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(sent) } : {}),
          ...headers,
        },
      })
      asked.on('error', reject)
      asked.on('response', async (res) => {
        let text = ''
        for await (const chunk of res) text += chunk
        const cookie = res.headers['set-cookie']?.[0] ?? ''
        resolve({ status: res.statusCode ?? 0, cookie, json: JSON.parse(text) })
      })
      asked.end(sent)
    })
}
async function profile(ask: Awaited<ReturnType<typeof hosted>>) {
  const { status, cookie, json } = await ask('/v1/demo', 'POST', {})
  assert.equal(status, 200)
  assert(json && typeof json === 'object' && 'account' in json)
  const account = String(json.account)
  return { set: cookie, account, own: { cookie: cookie.split(';')[0] ?? '', 'x-kucino-profile': account } }
}

test('a hosted copy answers only to its own secure address', async (t) => {
  const ask = await hosted(t)
  assert.equal((await ask('/v1/recipes')).status, 200)
  assert.equal((await ask('/v1/recipes', 'GET', undefined, { host: 'other.example' })).status, 403)
  assert.equal((await ask('/v1/recipes', 'GET', undefined, { host: `${HOST}:443` })).status, 403)
  for (const origin of [`http://${HOST}`, 'https://other.example', 'null'])
    assert.equal((await ask('/v1/demo', 'POST', {}, { origin })).status, 403, origin)
  assert.match(
    (await profile(ask)).set,
    /^kucino=[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Strict; Secure; Max-Age=604800$/,
  )
})

test('any server of a hosted copy knows the same person, and nobody else gets in', async (t) => {
  const [one, two] = [await hosted(t), await hosted(t)]
  const [mine, other] = [await profile(one), await profile(one)]
  assert.notEqual(mine.account, other.account)
  assert.equal((await two('/v1/me/bookmarks', 'GET', undefined, mine.own)).status, 200)
  const again = await two('/v1/demo', 'POST', {}, mine.own)
  assert(again.json && typeof again.json === 'object' && 'account' in again.json)
  assert.equal(again.json.account, mine.account)
  // One server's few visitors are not everyone, so it gives no numbers at all.
  const crowd = [mine, other, await profile(one)]
  for (const { own } of crowd)
    assert.equal((await one('/v1/me/bookmarks/adobo', 'PUT', { version }, own)).status, 200)
  assert.deepEqual((await one('/v1/popular', 'GET', undefined, mine.own)).json, [])
  const posing = { ...other.own, 'x-kucino-profile': mine.account }
  assert.equal((await two('/v1/me/bookmarks', 'GET', undefined, posing)).status, 401)
  assert.equal((await two('/v1/me/bookmarks', 'GET', undefined, { cookie: 'kucino=short' })).status, 401)
  // The id is no key: sending it as one opens an empty profile of its own at most.
  const guess = mine.account.replaceAll('-', '').padEnd(64, '0')
  const posed = { cookie: `kucino=${guess}`, 'x-kucino-profile': mine.account }
  assert.equal((await two('/v1/me/bookmarks', 'GET', undefined, posed)).status, 401)
})

test('cooking another server started is put off, never called gone', async (t) => {
  const [one, two] = [await hosted(t), await hosted(t)]
  const { own } = await profile(one)
  const key = () => ({ ...own, 'idempotency-key': randomUUID() })
  const start = { recipeId: 'adobo', version, portions: '1', locale: 'en' }
  const begun = await one('/v1/cooking-sessions', 'POST', start, key())
  assert.equal(begun.status, 201)
  assert(begun.json && typeof begun.json === 'object' && 'id' in begun.json && 'revision' in begun.json)
  const { id, revision } = begun.json
  const path = `/v1/cooking-sessions/${id}`
  assert.equal((await one(path, 'GET', undefined, own)).status, 200)
  // The app drops a dish that is gone and waits for one that is only busy.
  assert.equal((await two(path, 'GET', undefined, own)).status, 503)
  const event = { expectedRevision: revision, event: { kind: 'pause' } }
  assert.equal((await two(`${path}/events`, 'POST', event, key())).status, 503)
  // Somebody else's session looks the same as one that never was.
  const stranger = await profile(one)
  assert.equal((await one(path, 'GET', undefined, stranger.own)).status, 503)
})
