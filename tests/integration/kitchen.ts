/**
 * What a signed-in person keeps: hearts, the week, cookings and meals, in their own rows, asked
 * for with their own token. The same journeys run twice: against rows kept in memory
 * (tests/integration/account-kitchen.test.ts) and, where Postgres is installed, against the real
 * tables of supabase/migrations (tests/storage/account-rows.test.ts). Never against a real project.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import type { StandIn } from './supabase.ts'
import { heard, kucino, projectOf, visitor } from './visitor.ts'

const ANA = 'ana@kucino.test'
const version = 'wikibooks.4630209.1'
const adobo = { recipeId: 'adobo', version }
const code = (answer: { json: unknown }) => (answer.json as { code: string }).code
type Cooking = { id: string; revision: number; state: string; completedSteps: string[] }
const cooking = (answer: { json: unknown }) => answer.json as Cooking
const logged: string[] = []
for (const way of ['log', 'info', 'warn', 'error', 'debug'] as const) {
  const real = console[way].bind(console)
  console[way] = (...said: unknown[]) => {
    logged.push(said.map(String).join(' '))
    real(...said)
  }
}
type Options = { skip?: string }
/** Registers the journeys under a name, with the stand-in that `make` gives. */
export function kitchenJourneys(name: string, make: () => Promise<StandIn>, options: Options = {}) {
  const stands: StandIn[] = []
  /** Two Kucino servers before one project, and Ana signed in on a phone and on a tablet. */
  async function household(t: { after: (done: () => void) => void }) {
    const supabase = await make()
    stands.push(supabase)
    t.after(supabase.close)
    const [one, two] = [await kucino(t, projectOf(supabase)), await kucino(t, projectOf(supabase))]
    const phone = visitor(one)
    await phone.open()
    await phone.signIn(supabase, ANA)
    // The tablet holds the same sign-in, and is answered by the other server.
    const tablet = visitor(two)
    for (const [name, value] of phone.jar) if (name !== 'kucino') tablet.jar.set(name, value)
    await tablet.open()
    return { supabase, one, two, phone, tablet }
  }

  test(`${name}hearts and the week are kept for the person, on every device`, options, async (t) => {
    const { supabase, one, phone, tablet } = await household(t)
    for (let n = 0; n < 2; n++)
      assert.deepEqual((await phone.ask('/v1/me/bookmarks/adobo', 'PUT', { version })).json, [adobo])
    assert.equal(
      supabase.asked.filter(({ method, path }) => method === 'POST' && path.includes('/hearts')).length,
      1,
    )
    assert.deepEqual((await tablet.ask('/v1/me/bookmarks')).json, [adobo])
    assert.equal((await phone.ask('/v1/me/bookmarks/adobo', 'PUT', { version: 'wikibooks.1.1' })).status, 404)
    assert.equal((await phone.ask('/v1/me/bookmarks/a.b,c', 'DELETE')).status, 404)
    assert.deepEqual((await tablet.ask('/v1/me/bookmarks/adobo', 'DELETE')).json, [])
    assert.deepEqual((await phone.ask('/v1/me/bookmarks')).json, [])

    assert.deepEqual((await phone.ask('/v1/me/week')).json, { revision: 0, days: {} })
    const days = { '2026-12-28': { dinner: 'adobo' }, '2026-12-30': { breakfast: 'adobo', lunch: 'adobo' } }
    assert.deepEqual((await phone.ask('/v1/me/week', 'PUT', { revision: 0, days })).json, {
      revision: 1,
      days,
    })
    assert.deepEqual((await tablet.ask('/v1/me/week')).json, { revision: 1, days })
    // The tablet has not looked since: it must not write over the phone's week.
    const late = await tablet.ask('/v1/me/week', 'PUT', { revision: 0, days: {} })
    assert.deepEqual(
      [late.status, code(late), (late.json as { details: unknown }).details],
      [409, 'revision_conflict', { revision: 1 }],
    )
    assert.deepEqual((await tablet.ask('/v1/me/week', 'PUT', { revision: 1, days: {} })).json, {
      revision: 2,
      days: {},
    })
    // Who eats and what they must not eat never goes there.
    for (const more of [{ allergies: ['peanut'] }, { diet: 'halal' }, { adults: 2 }, { budget: null }])
      assert.equal((await phone.ask('/v1/me/week', 'PUT', { revision: 2, days, ...more })).status, 400)
    assert.equal(
      (await phone.ask('/v1/me/week', 'PUT', { revision: 2, days: { '2026-12-28': { dinner: 'Adobo!' } } }))
        .status,
      400,
    )
    // Eight days hold a week and the other side of midnight. More, or no date, is no week.
    const many = Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [`2026-12-0${i + 1}`, { dinner: 'adobo' }]),
    )
    for (const wrong of [many, { monday: { dinner: 'adobo' } }, [{ dinner: 'adobo' }]])
      assert.equal((await phone.ask('/v1/me/week', 'PUT', { revision: 2, days: wrong })).status, 400)
    assert.doesNotMatch(
      supabase.asked.map(({ body }) => body).join(),
      /allerg|diet|adults|kids|budget|halal|peanut/,
    )

    // A guest keeps the week on the device, and somebody else has a week of their own.
    const guest = visitor(one)
    await guest.open()
    assert.deepEqual(
      [(await guest.ask('/v1/me/week')).status, (await guest.ask('/v1/me/bookmarks')).status],
      [401, 200],
    )
    const ben = visitor(one)
    await ben.open()
    await ben.signIn(supabase, 'ben@kucino.test')
    assert.deepEqual((await ben.ask('/v1/me/week')).json, { revision: 0, days: {} })
  })

  test(
    `${name}one cooking on two devices and two servers: nothing twice, nothing written over`,
    options,
    async (t) => {
      const { phone, tablet } = await household(t)
      const start = { ...adobo, portions: '1', locale: 'en' }
      const key = { 'idempotency-key': randomUUID() }
      const begun = await phone.ask('/v1/cooking-sessions', 'POST', start, key)
      assert.equal(begun.status, 201, begun.text)
      const { id } = cooking(begun)
      // The same request once more, answered by the other server: the same cooking.
      assert.equal(cooking(await tablet.ask('/v1/cooking-sessions', 'POST', start, key)).id, id)
      assert.equal(
        (await tablet.ask('/v1/cooking-sessions', 'POST', { ...start, portions: '2' }, key)).status,
        409,
      )
      assert.deepEqual(
        ((await tablet.ask('/v1/cooking-sessions')).json as Cooking[]).map((one) => one.id),
        [id],
      )

      const move = (page: typeof phone, revision: number, stepId: string, k = randomUUID()) =>
        page.ask(
          `/v1/cooking-sessions/${id}/events`,
          'POST',
          { expectedRevision: revision, event: { kind: 'check', stepId, done: true } },
          { 'idempotency-key': k },
        )
      const first = randomUUID()
      assert.equal(cooking(await move(phone, 1, 'check', first)).revision, 2)
      // Sent again because the answer was lost, and answered by the other server: not done twice.
      assert.equal(cooking(await move(tablet, 1, 'check', first)).revision, 2)
      // The tablet still shows revision 1 and moves on from there.
      const stale = await move(tablet, 1, 'brown')
      assert.deepEqual(
        [stale.status, code(stale), (stale.json as { details: unknown }).details],
        [409, 'revision_conflict', { revision: 2 }],
      )
      assert.deepEqual(cooking(await tablet.ask(`/v1/cooking-sessions/${id}`)).completedSteps, ['check'])
      // Both at once from the same revision: one wins, the other is told to look again.
      const both = await Promise.all([move(phone, 2, 'brown'), move(tablet, 2, 'brown')])
      assert.deepEqual(both.map((one) => one.status).sort(), [200, 409])

      const finish = { expectedRevision: 3, confirmCooked: true, actualPortions: '1', consumePantry: false }
      const done = { 'idempotency-key': randomUUID() }
      const finished = await Promise.all(
        [phone, tablet, phone].map((page) =>
          page.ask(`/v1/cooking-sessions/${id}/complete`, 'POST', finish, done),
        ),
      )
      assert.deepEqual(
        finished.map((one) => [one.status, cooking(one).state, cooking(one).revision]),
        Array(3).fill([200, 'completed', 4]),
      )
      assert.equal(
        (await tablet.ask(`/v1/cooking-sessions/${id}/complete`, 'POST', finish, done)).status,
        200,
      )
      const meals = (await phone.ask('/v1/me/cooking-history')).json as {
        sessionId: string
        recipeId: string
        actualPortions: string
      }[]
      assert.deepEqual(
        meals.map((one) => [one.sessionId, one.recipeId, one.actualPortions]),
        [[id, 'adobo', '1']],
      )
      assert.deepEqual((await tablet.ask('/v1/cooking-sessions')).json, [])
      assert.equal((await move(phone, 4, 'check')).status, 409)
      assert.equal((await phone.ask(`/v1/cooking-sessions/${randomUUID()}`)).status, 404)
      assert.equal((await phone.ask('/v1/cooking-sessions/not-an-id')).status, 404)
    },
  )

  test(`${name}a token that is running out is renewed once, for all requests at once`, options, async (t) => {
    const supabase = await make()
    stands.push(supabase)
    t.after(supabase.close)
    // Under a minute to live, so every request finds it running out.
    supabase.life = 40
    const [one, two] = [await kucino(t, projectOf(supabase)), await kucino(t, projectOf(supabase))]
    const page = visitor(one)
    await page.open()
    const renewals = () =>
      supabase.asked.filter(({ path }) => path.includes('grant_type=refresh_token')).length
    assert.equal((await page.ask('/v1/account/code', 'POST', { email: ANA })).status, 200)
    const entered = await page.ask('/v1/account/enter', 'POST', { email: ANA, code: supabase.mail.get(ANA) })
    page.profile = (entered.json as { account: string }).account
    const old = new Map(page.jar)
    supabase.life = 3600
    const answers = await Promise.all(Array.from({ length: 6 }, () => page.ask('/v1/me/bookmarks')))
    assert.deepEqual([answers.map((one) => one.status), renewals()], [Array(6).fill(200), 1])
    assert.notEqual(page.jar.get('kucino-stay'), old.get('kucino-stay'))
    assert.equal((await page.ask('/v1/me/bookmarks')).cookies.length, 0)
    // A request that left with the old pair and reaches another server is not signed out.
    const late = visitor(two)
    for (const [name, value] of old) late.jar.set(name, value)
    late.profile = page.profile
    assert.equal((await late.ask('/v1/me/bookmarks')).status, 200)
    assert.equal(late.jar.get('kucino-stay'), page.jar.get('kucino-stay'))
    // A pair that is no longer good makes a guest. Its cookies stay until the page opens anew.
    supabase.reuse = -1
    const spent = visitor(await kucino(t, projectOf(supabase)))
    spent.jar.set('kucino-stay', old.get('kucino-stay') ?? '')
    spent.profile = page.profile
    const refused = await spent.ask('/v1/me/bookmarks')
    assert.deepEqual([refused.status, refused.cookies], [401, []])
    spent.profile = ''
    const opened = await spent.ask('/v1/demo', 'POST', {})
    assert.equal((opened.json as { person: unknown }).person, null)
    assert.deepEqual([...spent.jar.keys()], ['kucino'])
  })

  test(
    `${name}when the project is away, guests notice nothing and a signed-in device is told to try again`,
    options,
    async (t) => {
      const { supabase, one, phone } = await household(t)
      const guest = visitor(one)
      await guest.open()
      await phone.ask('/v1/me/bookmarks/adobo', 'PUT', { version })
      supabase.down = true
      for (const path of ['/v1/recipes', '/v1/me/bookmarks', '/v1/cooking-sessions', '/v1/popular'])
        assert.equal((await guest.ask(path)).status, 200, path)
      assert.equal((await guest.ask('/v1/demo', 'POST', {})).status, 200)
      assert.equal((await guest.ask('/v1/me/bookmarks/adobo', 'PUT', { version })).status, 200)
      // Signed in with a token that is still good: recipes go on, rows have to wait.
      assert.equal((await phone.ask('/v1/recipes')).status, 200)
      assert.deepEqual((await phone.open()).person, { id: supabase.id(ANA), email: ANA })
      for (const [path, method] of [
        ['/v1/me/bookmarks', 'GET'],
        ['/v1/me/week', 'GET'],
        ['/v1/me/bookmarks/adobo', 'DELETE'],
        ['/v1/cooking-sessions', 'GET'],
      ] as const) {
        const waiting = await phone.ask(path, method)
        assert.deepEqual(
          [waiting.status, code(waiting), (waiting.json as { retryable: boolean }).retryable],
          [503, 'accounts_unavailable', true],
          path,
        )
      }
      // A server that has never seen the project's keys cannot tell who this is, and says so.
      const fresh = visitor(await kucino(t, projectOf(supabase)))
      for (const [name, value] of phone.jar) fresh.jar.set(name, value)
      fresh.profile = phone.profile
      assert.deepEqual(
        [(await fresh.ask('/v1/me/bookmarks')).status, (await fresh.ask('/v1/demo', 'POST', {})).status],
        [503, 503],
      )
      assert.ok(fresh.jar.has('kucino-in'), 'a device was signed out because the project was away')
      const mail = await guest.ask('/v1/account/code', 'POST', { email: 'new@kucino.test' })
      assert.deepEqual([mail.status, code(mail)], [503, 'mail_unavailable'])
      // Leaving always works on the device.
      assert.equal((await fresh.ask('/v1/account/leave', 'POST', {})).status, 200)
      assert.deepEqual(
        [...fresh.jar.keys()].filter((name) => name !== 'kucino'),
        [],
      )
      supabase.down = false
      assert.deepEqual((await phone.ask('/v1/me/bookmarks')).json, [adobo])
    },
  )

  test(
    `${name}erasing takes every row and keeps the account; deleting the account takes both`,
    options,
    async (t) => {
      const { supabase, phone, tablet } = await household(t)
      const start = { ...adobo, portions: '1', locale: 'en' }
      const fill = async () => {
        await phone.ask('/v1/me/bookmarks/adobo', 'PUT', { version })
        const week = (await phone.ask('/v1/me/week')).json as { revision: number }
        await phone.ask('/v1/me/week', 'PUT', {
          revision: week.revision,
          days: { '2026-12-28': { dinner: 'adobo' } },
        })
        const { id } = cooking(
          await phone.ask('/v1/cooking-sessions', 'POST', start, { 'idempotency-key': randomUUID() }),
        )
        for (const [revision, stepId] of [
          [1, 'check'],
          [2, 'brown'],
        ] as const)
          await phone.ask(
            `/v1/cooking-sessions/${id}/events`,
            'POST',
            { expectedRevision: revision, event: { kind: 'check', stepId, done: true } },
            { 'idempotency-key': randomUUID() },
          )
        const finish = { expectedRevision: 3, confirmCooked: true, actualPortions: '1', consumePantry: false }
        assert.equal(
          (
            await phone.ask(`/v1/cooking-sessions/${id}/complete`, 'POST', finish, {
              'idempotency-key': randomUUID(),
            })
          ).status,
          200,
        )
        await phone.ask('/v1/cooking-sessions', 'POST', start, { 'idempotency-key': randomUUID() })
      }
      const kept = async (page: typeof phone) =>
        Promise.all(
          ['/v1/me/bookmarks', '/v1/me/cooking-history', '/v1/cooking-sessions'].map(
            async (path) => ((await page.ask(path)).json as unknown[]).length,
          ),
        )
      await fill()
      assert.deepEqual(await kept(tablet), [1, 1, 1])
      // "Erase my data", staying signed in.
      assert.equal((await phone.ask('/v1/demo?stay=1', 'DELETE')).status, 200)
      assert.deepEqual(
        [await kept(tablet), (await tablet.ask('/v1/me/week')).json],
        [[0, 0, 0], { revision: 0, days: {} }],
      )
      assert.deepEqual((await phone.open()).person, { id: supabase.id(ANA), email: ANA })
      // "Erase my data" as before: this device is a new guest afterwards.
      await fill()
      assert.equal((await phone.ask('/v1/demo', 'DELETE')).status, 200)
      assert.deepEqual([...phone.jar.keys()], [])
      assert.deepEqual(await kept(tablet), [0, 0, 0])

      // "Delete my account" on the tablet. The sign-in it shared with the phone ended when the
      // phone left, and what is over deletes nothing: it signs in itself first.
      assert.deepEqual(
        [(await tablet.ask('/v1/account', 'DELETE')).status, supabase.id(ANA) !== undefined],
        [401, true],
      )
      await tablet.signIn(supabase, ANA)
      await tablet.ask('/v1/me/bookmarks/adobo', 'PUT', { version })
      const second = new Map(tablet.jar)
      const id = supabase.id(ANA)
      assert.equal((await tablet.ask('/v1/account', 'DELETE')).status, 200)
      assert.deepEqual([...tablet.jar.keys()], ['kucino'])
      assert.equal(supabase.id(ANA), undefined)
      // Another device still holds a token that lives for an hour. It opens nothing.
      for (const [name, value] of second) phone.jar.set(name, value)
      phone.profile = id ?? ''
      assert.deepEqual(await kept(phone), [0, 0, 0])
      for (const [path, method, body, headers] of [
        ['/v1/me/bookmarks/adobo', 'PUT', { version }, {}],
        ['/v1/me/week', 'PUT', { revision: 0, days: {} }, {}],
        ['/v1/cooking-sessions', 'POST', start, { 'idempotency-key': randomUUID() }],
      ] as const)
        assert.equal((await phone.ask(path, method, body, headers)).status, 401, path)
      // Deleting what is gone is refused like every other change: the token is nobody's any more.
      const gone = await phone.ask('/v1/account', 'DELETE')
      assert.deepEqual([gone.status, code(gone)], [401, 'changed_profile'])
      phone.profile = ''
      const opened = (await phone.ask('/v1/demo', 'POST', {})).json as { person: unknown; account: string }
      assert.deepEqual(
        [opened.person, opened.account === id, [...phone.jar.keys()].filter((name) => name !== 'kucino')],
        [null, false, []],
      )
    },
  )

  test(
    name +
      'no token and no code is ever said or written down, and every request to the rows has a fixed shape',
    options,
    () => {
      const secret = new Set<string>()
      for (const supabase of stands) {
        for (const { body, path } of supabase.asked) {
          for (const [, token] of body.matchAll(/"(?:refresh_token|token)":"([^"]+)"/g))
            if (token) secret.add(token)
          assert.doesNotMatch(path, /@|::|select=\*|tx=/, path)
        }
        const prefers = new Set(
          supabase.asked.filter(({ path }) => path.startsWith('/rest/v1/')).map(({ prefer }) => prefer),
        )
        for (const one of prefers)
          assert.ok(
            ['', 'return=representation', 'resolution=merge-duplicates,return=minimal'].includes(one),
            one,
          )
      }
      assert.ok(secret.size >= 6, 'the test saw no secrets to look for')
      const said = heard.join('\n')
      for (const one of secret)
        assert.ok(!said.includes(one) && !logged.join('\n').includes(one), 'a code or a token got out')
      assert.doesNotMatch(said, /eyJ[A-Za-z0-9_-]{10,}\./, 'something that looks like a token was said')
      assert.doesNotMatch(logged.join('\n'), /@kucino\.test|eyJ/)
      // An error never repeats an address, and no answer carries what the project said in its own words.
      for (const one of heard)
        if (one.includes('"request_id"'))
          // The number of the request is made by chance and may hold any digits.
          assert.doesNotMatch(one.replace(/"request_id":"[^"]*"/g, ''), /@|otp_expired|PGRST|PT4|42501/)
    },
  )
}
