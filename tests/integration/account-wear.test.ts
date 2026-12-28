/**
 * What the second independent review found in the door of accounts, each as the journey it took:
 * somebody with an account of their own, or with cookies they made up, who wears the project out,
 * learns what others do with an address, or keeps a neighbour from getting in.
 * Against the stand-in (tests/integration/supabase.ts). No real project is anywhere near this.
 */
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { app } from '../../apps/api/server.ts'
import { type StandIn, standIn } from './supabase.ts'
import { kucino, projectOf, visitor } from './visitor.ts'

const ANA = 'ana@kucino.test'
const NOBODY = 'nobody@kucino.test'
const MINUTE = 60_000
const code = (answer: { json: unknown }) => (answer.json as { code: string }).code
const said = (answer: { status: number; text: string }) => `${answer.status} ${answer.text}`
const what = (answer: { status: number; json: unknown }) => `${answer.status} ${code(answer)}`
const calls = (supabase: StandIn, part: string) =>
  supabase.asked.filter(({ path }) => path.includes(part)).length
const RENEWALS = 'grant_type=refresh_token'
const madeUp = (bytes = 9) => randomBytes(bytes).toString('base64url')
type Page = ReturnType<typeof visitor>
/** Signs in with a token that lives so long, and gives tokens an hour again afterwards. */
async function shortLived(supabase: StandIn, page: Page, seconds: number, email = ANA) {
  supabase.life = seconds
  await page.open()
  await page.signIn(supabase, email)
  supabase.life = 3600
}
const asStranger = (url: string, from: string, stay: string, name = 'kucino-stay') => {
  const page = visitor(url, from)
  page.jar.set(name, stay)
  page.profile = randomUUID()
  return page
}

test('somebody with an account cannot have the server renew without end', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase))
  const page = visitor(url)
  await page.open()
  await page.signIn(supabase, ANA)
  const before = calls(supabase, RENEWALS)
  // Each time without the access cookie: only the stay cookie, which always renews.
  const heard: string[] = []
  for (let n = 0; n < 40; n++) {
    page.jar.delete('kucino-in')
    const answer = await page.ask('/v1/me/bookmarks')
    heard.push(answer.status === 200 ? '200' : what(answer))
  }
  const made = calls(supabase, RENEWALS) - before
  assert.ok(made <= 6, `the project was asked for ${made} renewals`)
  assert.deepEqual([...new Set(heard)], ['200', '503 accounts_unavailable'])
  // Somebody else, at the same address, is renewed all the same.
  const other = visitor(url)
  await shortLived(supabase, other, 1, 'ben@kucino.test')
  await sleep(1100)
  assert.equal((await other.ask('/v1/me/bookmarks')).status, 200)
})

test('renewals the project brakes for one caller do not switch renewing off for everybody', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase))
  const page = visitor(url)
  await shortLived(supabase, page, 1)
  await sleep(1100)
  const before = calls(supabase, RENEWALS)
  supabase.refuse.set('/auth/v1/token', 429)
  for (let n = 0; n < 15; n++)
    assert.equal(
      what(await asStranger(url, '127.0.0.2', madeUp()).ask('/v1/me/bookmarks')),
      '503 accounts_unavailable',
    )
  // The braked ones count against whoever sent them.
  const made = calls(supabase, RENEWALS) - before
  assert.ok(made <= 10, `the project was asked ${made} times by one caller it had braked`)
  // The brake is lifted: nobody else has to wait ten seconds for it.
  supabase.refuse.clear()
  assert.equal((await page.ask('/v1/me/bookmarks')).status, 200)
})

test('signing out with made-up cookies does not reach the project', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase))
  for (let n = 0; n < 50; n++) {
    const page = visitor(url, '127.0.0.2')
    page.jar.set('kucino-in', `${madeUp(30)}.${madeUp(60)}.${madeUp(64)}`)
    const left = await page.ask('/v1/account/leave', 'POST', {})
    assert.deepEqual([left.json, [...page.jar.keys()]], [{ left: true, ended: false }, []])
  }
  // Nor with a token that was real once and has run out.
  supabase.life = 1
  const old = supabase.token({ sub: randomUUID(), email: ANA, session_id: randomUUID() })
  supabase.life = 3600
  await sleep(1100)
  const late = visitor(url, '127.0.0.2')
  late.jar.set('kucino-in', old)
  assert.deepEqual((await late.ask('/v1/account/leave', 'POST', {})).json, { left: true, ended: false })
  assert.equal(calls(supabase, '/logout'), 0)

  // Real tokens, each of another sign-in: one caller still has only so many told to the project.
  for (let n = 0; n < 15; n++) {
    const page = visitor(url, '127.0.0.3')
    page.jar.set('kucino-in', supabase.token({ sub: randomUUID(), email: ANA, session_id: randomUUID() }))
    assert.equal((await page.ask('/v1/account/leave', 'POST', {})).status, 200)
  }
  assert.equal(calls(supabase, '/logout'), 10)
})

test('recipes do not wait for a sleeping project on a server that has just started', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const first = await kucino(t, projectOf(supabase))
  const page = visitor(first)
  await page.open()
  await page.signIn(supabase, ANA)
  // Another server, which has never fetched the project's keys, and a project that takes every
  // connection and answers none.
  const fresh = await kucino(t, projectOf(supabase))
  const guest = visitor(fresh, '127.0.0.2')
  await guest.open()
  supabase.asleep = true
  const plain = await guest.ask('/v1/recipes')
  const moved = visitor(fresh)
  for (const [name, value] of page.jar) if (name !== 'kucino') moved.jar.set(name, value)
  moved.profile = page.profile
  for (const [path, method, body] of [
    ['/v1/recipes', 'GET', undefined],
    ['/v1/popular', 'GET', undefined],
    ['/v1/plans/week', 'POST', {}],
  ] as const) {
    const began = performance.now()
    const [mine, theirs] = [await moved.ask(path, method, body), await guest.ask(path, method, body)]
    const took = performance.now() - began
    assert.ok(took < 1000, `${path} took ${Math.round(took)} ms`)
    assert.equal(mine.status, theirs.status, path)
    assert.notEqual(mine.status, 401, path)
  }
  assert.equal((await moved.ask('/v1/recipes')).text, plain.text)
})

test('while no mail goes out, nobody can tell an address that was just asked for', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase), () => Date.now() + ahead)
  supabase.refuse.set('/auth/v1/otp', 500)
  const ana = visitor(url)
  assert.equal(what(await ana.ask('/v1/account/code', 'POST', { email: ANA })), '503 mail_unavailable')
  // A stranger, within the minute: the address Ana just tried and one nobody tried.
  const stranger = visitor(url, '127.0.0.2')
  const tried = await stranger.ask('/v1/account/code', 'POST', { email: ANA })
  const untried = await stranger.ask('/v1/account/code', 'POST', { email: NOBODY })
  assert.deepEqual([what(tried), what(untried)], ['503 mail_unavailable', '503 mail_unavailable'])
  // A failure of the project's may be about one address, so the other address was tried. Ana's,
  // which just was, is not tried again for each who asks (account-outage.test.ts).
  assert.equal(calls(supabase, '/otp'), 2)
  // Mail is back. It is tried again after a minute, and both are told the same once more.
  supabase.refuse.clear()
  ahead += MINUTE + 1
  const other = visitor(url, '127.0.0.3')
  const again = [NOBODY, ANA].map((email) => other.ask('/v1/account/code', 'POST', { email }))
  assert.deepEqual((await Promise.all(again)).map(said), Array(2).fill('200 {"sent":true}'))
})

test('four places asking for an address do not keep its owner from getting a code', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase), () => Date.now() + ahead)
  // Once a minute, twenty in all: every mail the address may get in an hour from everybody.
  for (let n = 0; n < 20; n++) {
    ahead += MINUTE + 1
    const asked = await visitor(url, `127.0.1.${1 + (n % 4)}`).ask('/v1/account/code', 'POST', { email: ANA })
    assert.equal(said(asked), '200 {"sent":true}', `${n}`)
  }
  assert.equal(calls(supabase, '/otp'), 20)
  // Ana, from her own place, who has not asked this hour: her code goes out.
  ahead += 12 * MINUTE
  supabase.mail.delete(ANA)
  const ana = visitor(url, '127.0.1.9')
  assert.equal(said(await ana.ask('/v1/account/code', 'POST', { email: ANA })), '200 {"sent":true}')
  assert.equal(calls(supabase, '/otp'), 21)
  const entered = await ana.ask('/v1/account/enter', 'POST', { email: ANA, code: supabase.mail.get(ANA) })
  assert.equal(entered.status, 200, entered.text)
  // Not without end either: ten such first asks an hour, from however many new places.
  for (let n = 0; n < 12; n++) {
    ahead += MINUTE + 1
    const asked = await visitor(url, `127.0.3.${1 + n}`).ask('/v1/account/code', 'POST', { email: ANA })
    assert.equal(said(asked), '200 {"sent":true}', `${n}`)
  }
  assert.equal(calls(supabase, '/otp'), 30)
})

test('guesses by others do not tell whether the owner of an address has just signed in', async (t) => {
  const last: string[] = []
  for (const signsIn of [true, false]) {
    const supabase = await standIn()
    t.after(supabase.close)
    const url = await kucino(t, projectOf(supabase))
    const ana = visitor(url)
    await ana.open()
    if (signsIn) await ana.signIn(supabase, ANA)
    else assert.equal((await ana.ask('/v1/account/code', 'POST', { email: ANA })).status, 200)
    // Thirty wrong guesses from six places. The thirtieth must say the same both times.
    let heard = ''
    for (let n = 0; n < 30; n++) {
      const guess = { email: ANA, code: `333333${10 + n}` }
      heard = what(await visitor(url, `127.0.2.${1 + (n % 6)}`).ask('/v1/account/enter', 'POST', guess))
    }
    last.push(heard)
  }
  assert.deepEqual(last, ['401 code_wrong', '401 code_wrong'])
})

test('dead stay cookies from one address do not keep a neighbour there from being renewed', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase))
  const real = visitor(url)
  await shortLived(supabase, real, 1)
  await sleep(1100)
  // The same address as the real person's: a school, an office, a phone network.
  for (let n = 0; n < 12; n++) await asStranger(url, '', madeUp()).ask('/v1/me/bookmarks')
  const kept = await real.ask('/v1/me/bookmarks')
  assert.deepEqual([kept.status, kept.cookies.length], [200, 2])
})

test('made-up stay cookies from many places still reach the project only so often', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase))
  for (let n = 0; n < 100; n++)
    await asStranger(url, `127.0.${4 + (n >> 6)}.${1 + (n % 64)}`, madeUp()).ask('/v1/me/bookmarks')
  const made = calls(supabase, RENEWALS)
  assert.ok(made <= 60, `the project was asked ${made} times`)
})

const HOST = 'kucino.example'
test('on a host, a caller cannot be many by what it writes in front of its address', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const server = app({ db: ':memory:', hosts: [HOST], accounts: projectOf(supabase), pace: 60 })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const at = server.address()
  assert(at && typeof at === 'object')
  const url = `http://127.0.0.1:${at.port}`
  const ask = (forwarded: string) =>
    asStranger(url, '', madeUp(), '__Host-kucino-stay').ask('/v1/me/bookmarks', 'GET', undefined, {
      ...{ host: HOST, origin: `https://${HOST}` },
      'x-forwarded-for': forwarded,
    })
  const part = () => 1 + Math.floor(Math.random() * 250)
  // A first entry of its own choosing each time, before the address the host saw.
  for (let n = 0; n < 40; n++)
    assert.equal(
      what(await ask(`${part()}.${part()}.${part()}.${part()}, 203.0.113.7`)),
      n < 10 ? '401 changed_profile' : '503 accounts_unavailable',
      `${n}`,
    )
  assert.equal(calls(supabase, RENEWALS), 10)
  // Forty addresses of one /64, which a single home connection has.
  const hex = () => randomBytes(2).toString('hex')
  for (let n = 0; n < 40; n++) await ask(`2001:db8:7:7:${hex()}:${hex()}:${hex()}:${hex()}`)
  assert.equal(calls(supabase, RENEWALS), 20)
})
