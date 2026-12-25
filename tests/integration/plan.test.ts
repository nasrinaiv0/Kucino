import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { app } from '../../apps/api/server.ts'

test('the planner answers a signed-in tab from this origin, and nobody else', async (t) => {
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
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(url + path, {
      method: 'POST',
      headers: { origin: url, 'X-Kucino': 'recipe', 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  const wish = {
    budget: { amount_minor: 60_000, currency: 'PHP' },
    adults: 2,
    kids: 2,
    meal: 'auto',
    origin: 'auto',
    place: 'PH',
    hour: 12,
    locale: 'fil',
    avoid: [],
    prices: {},
    meat: null,
    menu: {},
    sort: 'value',
  }
  assert.equal((await post('/v1/plans/generate', wish)).status, 401)
  const opened = await post('/v1/demo', {})
  const cookie = opened.headers.get('set-cookie')?.split(';')[0] ?? ''
  const answer = await post('/v1/plans/generate', wish, { cookie })
  assert.equal(answer.status, 200)
  const plan = await answer.json()
  assert.deepEqual([plan.meal, plan.origin, plan.eaters, plan.reader], ['lunch', 'PH', 3, 'rules'])
  assert.ok(plan.dishes.length > 0 && plan.dishes.length <= 5)
  assert.equal(plan.dishes[0].groceries[0].name.fil.length > 0, true)
  // Nothing about the household is echoed that the tab did not send, and nothing is stored.
  assert.deepEqual(Object.keys(plan.request).sort(), [
    'adults',
    'avoid',
    'budget',
    'home',
    'kids',
    'locale',
    'meal',
    'meat',
    'menu',
    'origin',
    'prices',
    'sort',
  ])
  assert.equal(
    (await post('/v1/plans/generate', wish, { cookie, origin: 'https://untrusted.invalid' })).status,
    403,
  )
  assert.equal((await post('/v1/plans/generate', { ...wish, adults: 500 }, { cookie })).status, 400)
  assert.equal((await post('/v1/plans/generate', { ...wish, pad: 'x'.repeat(9000) }, { cookie })).status, 413)
  const get = await fetch(`${url}/v1/plans/generate`, { headers: { cookie } })
  assert.equal(get.status, 404)
})
