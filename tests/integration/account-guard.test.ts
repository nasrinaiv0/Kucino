/**
 * What an independent reviewer found in the door of accounts, each as a journey: a stranger who
 * wants to learn whether an address is in use, to wear the project out, to lock somebody out or
 * to go on with a copied cookie, and a project that answers what nobody expected.
 * Against the stand-in (tests/integration/supabase.ts). No real project is anywhere near this.
 */
import assert from 'node:assert/strict'
import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { type StandIn, standIn } from './supabase.ts'
import { kucino, projectOf, visitor } from './visitor.ts'

const ANA = 'ana@kucino.test'
const NOBODY = 'nobody@kucino.test'
const MINUTE = 60_000
const version = 'wikibooks.4630209.1'
const code = (answer: { json: unknown }) => (answer.json as { code: string }).code
const said = (answer: { status: number; text: string }) => `${answer.status} ${answer.text}`
const what = (answer: { status: number; json: unknown }) => `${answer.status} ${code(answer)}`
const calls = (supabase: StandIn, part: string) =>
  supabase.asked.filter(({ path }) => path.includes(part)).length
type Page = ReturnType<typeof visitor>
/** A second browser that holds a copy of the first one's cookies. */
const copyOf = (url: string, jar: Map<string, string>, profile: string, only?: string) => {
  const thief = visitor(url, '127.0.0.9')
  for (const [name, value] of jar) if (!only || name === only) thief.jar.set(name, value)
  thief.profile = profile
  return thief
}
/** Signs in with a token that lives so long, and gives tokens an hour again afterwards. */
async function shortLived(supabase: StandIn, page: Page, seconds: number) {
  supabase.life = seconds
  await page.open()
  await page.signIn(supabase, ANA)
  supabase.life = 3600
}

test('a stranger cannot tell an address somebody uses from one nobody uses', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase), () => Date.now() + ahead)
  const ana = visitor(url)
  await ana.open()
  await ana.signIn(supabase, ANA)
  assert.equal(calls(supabase, '/otp'), 1)

  // Within the minute in which Ana asked: the same answer, and no second mail to her address.
  const asker = visitor(url, '127.0.0.2')
  const asked = [ANA, NOBODY].map((email) => asker.ask('/v1/account/code', 'POST', { email }))
  assert.deepEqual((await Promise.all(asked)).map(said), Array(2).fill('200 {"sent":true}'))
  assert.equal(calls(supabase, '/otp'), 2)

  // One guess at each, eleven minutes after she signed in and twenty hours after.
  for (const [later, from] of [
    [11 * MINUTE, '127.0.0.3'],
    [20 * 60 * MINUTE, '127.0.0.4'],
  ] as const) {
    ahead = later
    const guesser = visitor(url, from)
    const used = await guesser.ask('/v1/account/enter', 'POST', { email: ANA, code: '00000000' })
    const unused = await guesser.ask('/v1/account/enter', 'POST', { email: NOBODY, code: '00000000' })
    assert.deepEqual([what(used), what(unused)], ['401 code_wrong', '401 code_wrong'], from)
  }
  // Whoever asked for both gets "old" for both, because of the asking and not of the address.
  ahead = 11 * MINUTE
  const own = [ANA, NOBODY].map((email) =>
    asker.ask('/v1/account/enter', 'POST', { email, code: '00000000' }),
  )
  assert.deepEqual((await Promise.all(own)).map(what), ['401 code_old', '401 code_old'])

  // The project's own "this address was asked for a moment ago" is not passed on either.
  supabase.refuse.set('/auth/v1/otp', 429)
  const braked = await visitor(url, '127.0.0.5').ask('/v1/account/code', 'POST', { email: 'c@kucino.test' })
  assert.equal(said(braked), '200 {"sent":true}')
})

test('made-up stay cookies do not make the server wear the project out', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase))
  const real = visitor(url)
  await shortLived(supabase, real, 40)
  const before = calls(supabase, 'grant_type=refresh_token')

  const madeUp = () => randomBytes(9).toString('base64url')
  const stranger = (stay: string, path: string) => {
    const page = visitor(url, '127.0.0.2')
    page.jar.set('kucino-stay', stay)
    return page.ask(
      path,
      'GET',
      undefined,
      path === '/v1/recipes' ? {} : { 'x-kucino-profile': randomUUID() },
    )
  }
  // Three hundred, a hundred of them at once. Where nobody need be known, the project is not asked.
  await Promise.all(Array.from({ length: 100 }, () => stranger(madeUp(), '/v1/me/bookmarks')))
  for (let n = 0; n < 100; n++) await stranger(madeUp(), '/v1/me/bookmarks')
  for (let n = 0; n < 100; n++) assert.equal((await stranger(madeUp(), '/v1/recipes')).status, 200)
  const made = calls(supabase, 'grant_type=refresh_token') - before
  assert.ok(made <= 10, `the project was asked ${made} times`)

  // One refused cookie shown again and again is asked about once, and what cannot be a token never.
  const other = visitor(url, '127.0.0.3')
  const same = madeUp()
  other.jar.set('kucino-stay', same)
  other.profile = randomUUID()
  for (let n = 0; n < 5; n++) assert.equal((await other.ask('/v1/me/bookmarks')).status, 401)
  for (const never of ['short', 'with.dots.in.it', 'x'.repeat(600)]) {
    other.jar.set('kucino-stay', never)
    assert.equal((await other.ask('/v1/me/bookmarks')).status, 401, never)
  }
  assert.equal(calls(supabase, 'grant_type=refresh_token') - before, made + 1)

  // Somebody real, from elsewhere, whose token is running out is renewed all the same.
  const old = real.jar.get('kucino-stay')
  assert.equal((await real.ask('/v1/recipes')).cookies.length, 0, 'renewed where nobody need be known')
  const kept = await real.ask('/v1/me/bookmarks')
  assert.deepEqual([kept.status, kept.cookies.length], [200, 2])
  assert.notEqual(real.jar.get('kucino-stay'), old)
})

test("a stranger's guesses and asking do not lock the owner of an address out", async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase), () => Date.now() + ahead)
  const ana = visitor(url)
  assert.equal((await ana.ask('/v1/account/code', 'POST', { email: ANA })).status, 200)
  assert.match(supabase.mail.get(ANA) ?? '', /^[0-9]{8}$/)

  const stranger = visitor(url, '127.0.0.2')
  for (let n = 0; n < 5; n++)
    assert.equal(
      code(await stranger.ask('/v1/account/enter', 'POST', { email: ANA, code: `1111111${n}` })),
      'code_wrong',
    )
  const sixth = await stranger.ask('/v1/account/enter', 'POST', { email: ANA, code: '11111116' })
  assert.equal(what(sixth), '429 too_soon')
  const right = await ana.ask('/v1/account/enter', 'POST', { email: ANA, code: supabase.mail.get(ANA) })
  assert.equal(right.status, 200, right.text)

  // Five asks by the stranger, a minute apart. The owner asks 25 minutes later and gets a code.
  for (let n = 0; n < 5; n++) {
    ahead += MINUTE + 1
    assert.equal((await stranger.ask('/v1/account/code', 'POST', { email: ANA })).status, 200, `${n}`)
  }
  ahead += MINUTE + 1
  assert.equal(what(await stranger.ask('/v1/account/code', 'POST', { email: ANA })), '429 too_soon')
  ahead += 25 * MINUTE
  const mails = calls(supabase, '/otp')
  assert.equal(said(await ana.ask('/v1/account/code', 'POST', { email: ANA })), '200 {"sent":true}')
  assert.equal(calls(supabase, '/otp'), mails + 1)
})

test('over all callers an address is still not asked for, or guessed at, without end', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase), () => Date.now() + ahead)
  // Twenty mails an hour to one address, whoever asks. Past that the answer stays the same.
  for (let n = 0; n < 23; n++) {
    ahead += MINUTE + 1
    const asked = await visitor(url, `127.0.1.${1 + (n % 6)}`).ask('/v1/account/code', 'POST', { email: ANA })
    assert.equal(said(asked), '200 {"sent":true}', `${n}`)
  }
  assert.equal(calls(supabase, '/otp'), 20)
  // Thirty guesses in a quarter of an hour, from however many places.
  for (let n = 0; n < 30; n++) {
    const guess = { email: ANA, code: `222222${10 + n}` }
    assert.equal(
      what(await visitor(url, `127.0.2.${1 + (n % 8)}`).ask('/v1/account/enter', 'POST', guess)),
      '401 code_wrong',
      `${n}`,
    )
  }
  const more = await visitor(url, '127.0.2.9').ask('/v1/account/enter', 'POST', {
    email: ANA,
    code: '22222299',
  })
  assert.equal(what(more), '429 too_soon')
  assert.equal(calls(supabase, '/verify'), 30)
})

test('signing out ends the copies of the cookies too', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const [one, two] = [await kucino(t, projectOf(supabase)), await kucino(t, projectOf(supabase))]
  const page = visitor(one)
  await page.open()
  await page.signIn(supabase, ANA)
  const id = page.profile
  assert.equal((await page.ask('/v1/me/bookmarks/adobo', 'PUT', { version })).status, 200)
  const copied = new Map(page.jar)
  assert.deepEqual((await page.ask('/v1/account/leave', 'POST', {})).json, { left: true, ended: true })

  // On the server that signed out, the old token opens nothing from that moment.
  const thief = copyOf(one, copied, id)
  for (const [path, method, body] of [
    ['/v1/me/week', 'GET', undefined],
    ['/v1/me/week', 'PUT', { revision: 0, days: {} }],
    ['/v1/me/bookmarks/adobo', 'DELETE', undefined],
    ['/v1/demo?stay=1', 'DELETE', undefined],
    ['/v1/account', 'DELETE', undefined],
  ] as const)
    assert.equal(what(await thief.ask(path, method, body)), '401 changed_profile', `${method} ${path}`)
  thief.profile = ''
  assert.equal((await thief.open()).person, null)
  // On another server, which knows nothing of the signing out, it deletes and erases nothing.
  const elsewhere = copyOf(two, copied, id)
  for (const path of ['/v1/account', '/v1/demo?stay=1', '/v1/demo'])
    assert.equal(what(await elsewhere.ask(path, 'DELETE')), '401 changed_profile', path)
  assert.ok(supabase.id(ANA), 'the account was deleted with a copied cookie')
  const back = visitor(two)
  await back.open()
  await back.signIn(supabase, ANA)
  assert.equal(((await back.ask('/v1/me/bookmarks')).json as unknown[]).length, 1)
})

test('a pair renewed a moment before signing out is over with it', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase))
  const page = visitor(url)
  await shortLived(supabase, page, 40)
  const id = page.profile
  const first = new Map(page.jar)
  // Renewed: the server now remembers which new pair belongs to the old stay cookie.
  assert.equal((await page.ask('/v1/me/bookmarks')).cookies.length, 2)
  assert.equal((await copyOf(url, first, id, 'kucino-stay').ask('/v1/me/bookmarks')).status, 200)
  assert.deepEqual((await page.ask('/v1/account/leave', 'POST', {})).json, { left: true, ended: true })
  const late = await copyOf(url, first, id, 'kucino-stay').ask('/v1/me/bookmarks')
  assert.deepEqual([what(late), late.cookies], ['401 changed_profile', []])
})

test('signing out while the project is away says so, and the stay cookie is over here', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase))
  const page = visitor(url)
  await page.open()
  await page.signIn(supabase, ANA)
  const id = page.profile
  const copied = new Map(page.jar)
  supabase.down = true
  const left = await page.ask('/v1/account/leave', 'POST', {})
  assert.deepEqual([left.json, [...page.jar.keys()]], [{ left: true, ended: false }, ['kucino']])
  assert.equal(calls(supabase, '/logout'), 2, 'the project is asked a second time')
  supabase.down = false
  const renewals = calls(supabase, 'grant_type=refresh_token')
  const thief = copyOf(url, copied, id)
  assert.equal(what(await thief.ask('/v1/me/bookmarks')), '401 changed_profile')
  thief.jar.delete('kucino-in')
  assert.equal(what(await thief.ask('/v1/me/bookmarks')), '401 changed_profile')
  assert.equal(calls(supabase, 'grant_type=refresh_token'), renewals)
})

test('a project that does not take the key signs nobody out and tells no tales', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase), () => Date.now() + ahead)
  const page = visitor(url)
  await shortLived(supabase, page, 1)
  const id = page.profile
  await sleep(1100)
  const held = [...page.jar.keys()]

  // The owner changed the publishable key: every call is answered 401 Invalid API key.
  supabase.refuse.set('/auth/v1/', 401)
  for (const [path, method] of [
    ['/v1/me/bookmarks', 'GET'],
    ['/v1/demo', 'POST'],
  ] as const) {
    const waiting = await page.ask(path, method, method === 'POST' ? {} : undefined)
    assert.deepEqual([what(waiting), waiting.cookies], ['503 accounts_unavailable', []], path)
  }
  assert.deepEqual([...page.jar.keys()], held, 'signed out because the key was wrong')
  const guest = visitor(url, '127.0.0.2')
  const asked = await guest.ask('/v1/account/code', 'POST', { email: NOBODY })
  assert.equal(what(asked), '503 mail_unavailable')
  const entered = await guest.ask('/v1/account/enter', 'POST', { email: NOBODY, code: '12345678' })
  assert.equal(what(entered), '503 accounts_unavailable')

  // The key is repaired: the person is still signed in. (The server waits ten seconds first.)
  supabase.refuse.clear()
  ahead += 10_001
  assert.equal((await page.ask('/v1/me/bookmarks')).status, 200)
  // "Is this person still there?" answered with the wrong key is no "gone" either.
  supabase.refuse.set('/auth/v1/user', 401)
  assert.deepEqual((await page.open()).person, { id: supabase.id(ANA), email: ANA })
  assert.equal(page.profile, id)
  assert.ok(page.jar.has('kucino-stay'))
  assert.equal(what(await page.ask('/v1/account', 'DELETE')), '503 accounts_unavailable')
  assert.ok(supabase.id(ANA))

  // The rows are asked for with the same key. "Invalid API key" there is no "you are signed out"
  // either: a page that opens again to compare would be told she is signed in, and go round.
  supabase.refuse.clear()
  supabase.refuse.set('/rest/v1/', 401)
  for (const path of ['/v1/me/bookmarks', '/v1/me/week', '/v1/cooking-sessions', '/v1/me/cooking-history'])
    assert.equal(what(await page.ask(path)), '503 accounts_unavailable', path)
  const given = await page.ask('/v1/me/bookmarks/adobo', 'PUT', { version })
  assert.equal(what(given), '503 accounts_unavailable')
  assert.equal((await page.open()).account, id)
  // A token the database itself no longer takes still means "begin again". (This server's clock
  // is set back, so that it passes on a token whose second is over.)
  supabase.refuse.clear()
  supabase.life = 1
  const late = copyOf(url, new Map([['kucino-in', supabase.token({ sub: id, email: ANA })]]), id)
  await sleep(1100)
  ahead = -120_000
  assert.equal(what(await late.ask('/v1/me/bookmarks')), '401 changed_profile')
})

test('recipes never wait for the project, also for somebody whose hour is over', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase), () => Date.now() + ahead)
  const page = visitor(url)
  await shortLived(supabase, page, 1)
  const guest = visitor(url, '127.0.0.2')
  await guest.open()
  await sleep(1100)
  supabase.down = true
  const renewals = calls(supabase, 'grant_type=refresh_token')

  // With the profile header a signed-in page sends, and exactly what a guest gets.
  for (const [path, method, body] of [
    ['/v1/recipes', 'GET', undefined],
    [`/v1/recipes/adobo/versions/${version}`, 'GET', undefined],
    [`/v1/recipes/adobo/versions/${version}/scene?tier=lite`, 'GET', undefined],
    ['/v1/popular', 'GET', undefined],
    ['/v1/plans/week', 'POST', {}],
  ] as const) {
    const [mine, theirs] = [await page.ask(path, method, body), await guest.ask(path, method, body)]
    assert.equal(mine.status, theirs.status, path)
    assert.notEqual(mine.status, 503, path)
    if (method === 'GET') assert.equal(mine.text, theirs.text, path)
  }
  assert.equal((await page.ask('/v1/recipes')).status, 200)
  // The guest cookie of a device lasts a week and a sign-in sixty days: without it, the same.
  page.jar.delete('kucino')
  for (const [path, method, body] of [
    ['/v1/recipes', 'GET', undefined],
    ['/v1/popular', 'GET', undefined],
    ['/v1/plans/week', 'POST', {}],
    ['/v1/plans/generate', 'POST', {}],
  ] as const) {
    const [mine, theirs] = [await page.ask(path, method, body), await guest.ask(path, method, body)]
    assert.equal(what(mine), what(theirs), `${path} without a guest cookie`)
  }
  assert.equal(calls(supabase, 'grant_type=refresh_token'), renewals)

  // What is the person's own waits, and the project is asked once in ten seconds, not every time.
  for (let n = 0; n < 5; n++)
    assert.equal(what(await page.ask('/v1/me/bookmarks')), '503 accounts_unavailable')
  assert.equal(what(await page.ask('/v1/demo', 'POST', {})), '503 accounts_unavailable')
  assert.equal(calls(supabase, 'grant_type=refresh_token'), renewals + 1)
  // A page that says it is somebody else than its cookies say is still refused where that is known.
  supabase.down = false
  ahead += 10_001
  assert.equal((await page.ask('/v1/me/bookmarks')).status, 200)
  const stale = await page.ask('/v1/recipes', 'GET', undefined, { 'x-kucino-profile': randomUUID() })
  assert.equal(what(stale), '401 changed_profile')
})

test('one key the server cannot read does not cost the keys it can', async (t) => {
  const others: Record<string, unknown> = {
    'an Ed25519 key': { ...generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }), kid: 'ed' },
    'a shared secret': { kty: 'oct', k: randomBytes(32).toString('base64url'), kid: 'shared', alg: 'HS256' },
    'a broken EC key': { kty: 'EC', crv: 'P-256', x: 'AA', y: 'AA', kid: 'broken' },
    'something that is no key': 'text',
  }
  for (const [name, key] of Object.entries(others)) {
    const supabase = await standIn()
    t.after(supabase.close)
    supabase.otherKeys.push(key)
    const page = visitor(await kucino(t, projectOf(supabase)))
    await page.open()
    assert.deepEqual((await page.signIn(supabase, ANA)).person, { id: supabase.id(ANA), email: ANA }, name)
  }
  // With no usable key at all, nobody can be told from a forger: that is "away", for everybody.
  const supabase = await standIn()
  t.after(supabase.close)
  const page = visitor(await kucino(t, projectOf(supabase)))
  assert.equal((await page.ask('/v1/account/code', 'POST', { email: ANA })).status, 200)
  supabase.refuse.set('/auth/v1/.well-known', 200)
  const entered = await page.ask('/v1/account/enter', 'POST', { email: ANA, code: supabase.mail.get(ANA) })
  assert.equal(what(entered), '503 accounts_unavailable')
})
