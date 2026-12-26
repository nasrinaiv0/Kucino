import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { app } from '../../apps/api/server.ts'

test('local recipe HTTP journey, strict origin, isolation, optimistic revisions and explicit confirmation', async (t) => {
  const server = app({ db: ':memory:' })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const at = server.address()
  assert(at && typeof at === 'object')
  const url = `http://127.0.0.1:${at.port}`
  const accounts = new Map<string, string>()
  async function request(
    path: string,
    cookie = '',
    method = 'GET',
    body?: unknown,
    overrides: Record<string, string> = {},
  ) {
    const profile = accounts.get(cookie)
    const headers: Record<string, string> = {
      cookie,
      origin: url,
      'X-Kucino': 'recipe',
      ...(profile ? { 'X-Kucino-Profile': profile } : {}),
      ...overrides,
    }
    if (method !== 'GET') headers['content-type'] = 'application/json'
    return fetch(url + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  }
  assert.equal((await request('/v1/me/bookmarks')).status, 401)
  assert.equal(
    (await request('/v1/demo', '', 'POST', {}, { origin: 'https://untrusted.invalid' })).status,
    403,
  )
  assert.equal((await request('/v1/demo', '', 'POST', {}, { origin: 'null' })).status, 403)
  assert.equal((await request('/v1/recipes')).headers.get('referrer-policy'), 'same-origin')
  const bootstrap = async () => {
    const r = await request('/v1/demo', '', 'POST', {})
    assert.equal(r.status, 200)
    assert.match(r.headers.get('set-cookie') ?? '', /HttpOnly/)
    const cookie = r.headers.get('set-cookie')?.split(';')[0]
    assert(cookie)
    accounts.set(cookie, (await r.json()).account)
    return cookie
  }
  const a = await bootstrap(),
    b = await bootstrap()
  assert.notEqual(a, b)
  const recipeId = 'adobo',
    version = 'wikibooks.4630209.1'
  const stale = { 'X-Kucino-Profile': accounts.get(a) ?? '' }
  assert.equal((await request('/v1/me/bookmarks', b, 'GET', undefined, stale)).status, 401)
  assert.equal(
    (await request('/v1/me/bookmarks', b, 'GET', undefined, { 'X-Kucino-Profile': '' })).status,
    401,
  )
  assert.equal((await request('/v1/me/bookmarks/adobo', b, 'PUT', { version }, stale)).status, 401)
  assert.equal(
    (
      await request(
        '/v1/cooking-sessions',
        b,
        'POST',
        { recipeId, version, portions: '1', locale: 'en' },
        { ...stale, 'idempotency-key': randomUUID() },
      )
    ).status,
    401,
  )
  assert.equal((await request('/v1/demo', b, 'DELETE', undefined, stale)).status, 401)
  assert.equal((await request('/v1/demo', b, 'POST', {}, stale)).status, 401)
  assert.deepEqual(await (await request('/v1/cooking-sessions', b)).json(), [])
  const versionPath = `/v1/recipes/${recipeId}/versions/${version}`
  const detail = await (await request(`${versionPath}?portions=2&locale=en`, a)).json()
  assert.equal(detail.lines[1].measurement, '160 ml')
  assert.equal((await request(`${versionPath}?portions=0.01`, a)).status, 422)
  assert.equal((await request(`${versionPath}0`, a)).status, 404)
  const scene = await (await request(`${versionPath}/scene?tier=lite`, a)).json()
  const model = await request(scene.finished.url, a)
  assert.equal(model.status, 200)
  assert.equal(model.headers.get('content-type'), 'model/gltf-binary')
  assert.equal((await model.arrayBuffer()).byteLength, scene.finished.bytes)
  assert.equal(
    (await request(scene.finished.url.replace(scene.finished.sha256, 'x'.repeat(64)), a)).status,
    404,
  )
  assert.equal(
    (await request('/v1/me/bookmarks/adobo', a, 'PUT', { version, user_id: 'forged' })).status,
    400,
  )
  for (let i = 0; i < 2; i++)
    assert.equal((await request('/v1/me/bookmarks/adobo', a, 'PUT', { version })).status, 200)
  assert.deepEqual(await (await request('/v1/me/bookmarks', b)).json(), [])
  assert.deepEqual(await (await request('/v1/me/bookmarks', a)).json(), [{ recipeId, version }])
  const start = { recipeId, version, portions: '1', locale: 'en' }
  const sessions = '/v1/cooking-sessions'
  const key = { 'idempotency-key': randomUUID() }
  const write = async (path: string, body: unknown, k = key) => request(sessions + path, a, 'POST', body, k)
  assert.equal((await request(sessions, a, 'POST', start)).status, 400)
  const response = await write('', start)
  assert.equal(response.status, 201)
  const active = await response.json()
  assert.equal(active.id, (await (await write('', start)).json()).id)
  assert.equal((await write('', { ...start, portions: '2' })).status, 409)
  const id = `/${active.id}`
  assert.equal((await request(sessions + id, b)).status, 404)
  assert.equal(
    (
      await write(`${id}/complete`, {
        expectedRevision: 1,
        confirmCooked: false,
        consumePantry: false,
        actualPortions: '1',
      })
    ).status,
    400,
  )
  assert.deepEqual(await (await request('/v1/me/cooking-history', a)).json(), [])
  let revision = active.revision
  for (const stepId of ['check', 'brown']) {
    const r = await write(
      `${id}/events`,
      { expectedRevision: revision, event: { kind: 'check', stepId, done: true } },
      { 'idempotency-key': randomUUID() },
    )
    assert.equal(r.status, 200)
    revision++
  }
  const finish = {
    expectedRevision: revision,
    confirmCooked: true,
    actualPortions: '1',
    consumePantry: false,
  }
  const results = await Promise.all([1, 2].map(() => write(`${id}/complete`, finish)))
  assert.deepEqual(
    results.map((r) => r.status),
    [200, 200],
  )
  assert.equal((await (await request('/v1/me/cooking-history', a)).json()).length, 1)
  assert.deepEqual(await (await request('/v1/me/cooking-history', b)).json(), [])
  // Everybody sees how many, once enough people did it, and nothing that says who.
  assert.equal((await request('/v1/popular')).status, 401)
  assert.deepEqual(await (await request('/v1/popular', b)).json(), [])
  const crowd = [b, await bootstrap()]
  for (const one of crowd)
    assert.equal((await request('/v1/me/bookmarks/adobo', one, 'PUT', { version })).status, 200)
  assert.deepEqual(await (await request('/v1/popular', b)).json(), [
    { dish: 'adobo', loved: 3, cooked: 0, both: 0 },
  ])
  assert.equal((await request('/v1/demo', a, 'DELETE')).status, 200)
  assert.equal((await request(sessions + id, a)).status, 401)
  assert.deepEqual(await (await request('/v1/popular', b)).json(), [])
})
