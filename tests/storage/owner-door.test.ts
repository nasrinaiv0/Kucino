/**
 * Who gets into the owner console, and who does not: tried through the server, with the real
 * tables and functions answering (tests/storage/console.ts).
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Enrolment, Me } from '../../packages/contracts/owner.ts'
import { totp } from '../integration/supabase.ts'
import { kucino, visitor } from '../integration/visitor.ts'
import { cluster } from './cluster.ts'
import { CALLS, code, desk, owner, PASSWORD, world } from './console.ts'

const { psql, options } = cluster()
const BOSS = 'boss@example.test'
const ANA = 'ana@example.test'
const count = (sql: string) => Number(psql(sql).trim())

test('without a project there is no console at all, and the app answers as it always did', async (t) => {
  const url = await kucino(t, null)
  for (const path of ['/owner', '/owner/', '/owner/index.html', '/owner/v1/me', '/owner/v1/dishes']) {
    const answer = await fetch(url + path, { headers: { 'x-kucino': 'owner' }, redirect: 'manual' })
    assert.equal(answer.status, 404, path)
  }
  const entered = await desk(url).ask('enter', 'POST', { email: BOSS, password: PASSWORD })
  assert.equal(code(entered), '404 unavailable')
  const opened = (await visitor(url).open()) as Record<string, unknown>
  assert.equal('settings' in opened || 'plans' in opened, false)
})
test('the page is one of its own: strict rules, never kept, not for search engines', options, async (t) => {
  const { url } = await world(t, psql)
  const page = await fetch(`${url}/owner/`)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /<h1>Owner console<\/h1>/)
  assert.equal(page.headers.get('cache-control'), 'no-store')
  assert.match(page.headers.get('x-robots-tag') ?? '', /noindex/)
  const rules = page.headers.get('content-security-policy') ?? ''
  assert.match(rules, /default-src 'none'/)
  assert.match(rules, /frame-ancestors 'none'/)
  assert.doesNotMatch(rules, /unsafe|blob:|https:|\*/)
  assert.equal((await fetch(`${url}/owner`, { redirect: 'manual' })).status, 308)
  for (const path of ['/owner/.env', '/owner/a/b.js', '/owner/index.htm'])
    assert.equal((await fetch(url + path)).status, 404, path)
  // An answer of the console's own server is never kept either.
  const me = await desk(url).ask('me')
  assert.equal(code(me), '401 sign_in')
})
test(
  'a call from anywhere but the console itself is refused before anything is looked at',
  options,
  async (t) => {
    const { url, supabase } = await world(t, psql)
    owner(supabase, psql, BOSS)
    const inside = await desk(url).enter(supabase, BOSS)
    const before = supabase.asked.length
    const tricks: Record<string, string>[] = [
      { 'x-kucino': 'recipe' },
      { 'x-kucino': '' },
      { origin: 'https://evil.example' },
      { 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-site': 'same-site' },
      { host: 'evil.example' },
    ]
    for (const trick of tricks) {
      assert.equal(
        code(await inside.ask('people', 'GET', undefined, trick)),
        '403 origin',
        JSON.stringify(trick),
      )
      if (!('sec-fetch-site' in trick) || trick['sec-fetch-site'] === 'cross-site') {
        const write = await inside.ask(
          'settings/limits',
          'PUT',
          { value: { hearts: 1, days: 1 }, revision: 0 },
          trick,
        )
        assert.equal(code(write), '403 origin', JSON.stringify(trick))
      }
    }
    assert.equal(supabase.asked.length, before, 'the project was asked for a refused call')
    // The app's own word does not open the console, and the console's does not open the app.
    assert.equal((await inside.browser.ask('/v1/demo', 'POST', {}, { 'x-kucino': 'owner' })).status, 403)
    const big = { value: { hearts: 1, days: 1 }, revision: 0, more: 'x'.repeat(40_000) }
    assert.equal((await inside.ask('settings/limits', 'PUT', big)).status, 413)
    assert.equal(count('select count(*) from private.settings'), 0)
  },
)
test('a wrong password, nobody, and somebody who is no owner hear the very same', options, async (t) => {
  const { url, supabase } = await world(t, psql)
  owner(supabase, psql, BOSS)
  const ana = supabase.make(ANA, PASSWORD)
  const tries: [string, string][] = [
    [BOSS, 'not the password'],
    ['nobody@example.test', PASSWORD],
    [ANA, PASSWORD],
  ]
  const said: string[] = []
  for (const [email, password] of tries) {
    const one = desk(url)
    const began = performance.now()
    const answer = await one.ask('enter', 'POST', { email, password })
    assert.ok(performance.now() - began >= 75, `${email} was answered too early`)
    assert.deepEqual(answer.cookies, [], email)
    said.push(`${answer.status} ${answer.text.replace(/"request_id":"[^"]+"/, '')}`)
    assert.equal(code(await one.ask('me')), '401 sign_in')
  }
  assert.equal(new Set(said).size, 1, said.join('\n'))
  assert.match(said[0] ?? '', /^401 .*"code":"wrong"/)
  // Ana's password was right: the sign-in it made is ended again, and she holds nothing.
  assert.equal(count(`select count(*) from auth.sessions where user_id = '${ana}'`), 0)
  for (const wrong of [
    { email: BOSS },
    { email: 'no address', password: 'x' },
    { email: BOSS, password: '' },
  ])
    assert.equal((await desk(url).ask('enter', 'POST', wrong)).status, 400)
})
test(
  'address and password, then the authenticator: only after its code does anything open',
  options,
  async (t) => {
    const { url, supabase } = await world(t, psql)
    owner(supabase, psql, BOSS)
    const boss = desk(url)
    const entered = await boss.ask('enter', 'POST', {
      email: ` ${BOSS.toUpperCase()} `.trim(),
      password: PASSWORD,
    })
    assert.equal(entered.status, 200, entered.text)
    const first = entered.json as Me
    assert.deepEqual([first.step, first.email], ['enrol', BOSS])
    assert.ok(first.until > Date.now() && first.until <= Date.now() + 3_600_000)
    // One cookie of its own: no script reads it, no other site sends it, and no call of the app carries it.
    const [cookie = '', ...others] = entered.cookies
    assert.deepEqual(others, [])
    assert.match(cookie, /^kucino-owner=[^;]+; Path=\/owner\/v1; HttpOnly; SameSite=Strict; Max-Age=\d+$/)
    assert.ok(Number(/Max-Age=(\d+)/.exec(cookie)?.[1]) <= 3600)
    assert.doesNotMatch(entered.text, /eyJ|access|refresh|token/)
    // With the password alone: nothing.
    for (const [method, path, body] of CALLS)
      assert.equal(code(await boss.ask(path, method, body)), '403 second_factor', path)
    assert.equal(((await boss.ask('me')).json as Me).step, 'enrol')
    assert.equal(code(await boss.ask('verify', 'POST', { code: '123456' })), '409 not_enrolled')
    const shown = await boss.ask('factor', 'POST', {})
    const { qr, secret } = shown.json as Enrolment
    assert.match(qr, /^<svg /)
    assert.match(secret, /^[A-Z2-7]{16,}$/)
    // Asked again before a code was given: a new secret, and the old one is gone.
    const again = (await boss.ask('factor', 'POST', {})).json as Enrolment
    assert.notEqual(again.secret, secret)
    assert.deepEqual(
      supabase.factors(BOSS).map((one) => one.secret),
      [again.secret],
    )
    assert.equal(code(await boss.ask('verify', 'POST', { code: totp(secret) })), '401 wrong')
    for (const bad of ['12345', '1234567', 'abcdef', 123456])
      assert.equal((await boss.ask('verify', 'POST', { code: bad })).status, 400)
    const inside = await boss.ask('verify', 'POST', { code: totp(again.secret) })
    assert.equal(inside.status, 200, inside.text)
    assert.equal((inside.json as Me).step, 'in')
    assert.doesNotMatch(inside.text, /eyJ|access|refresh|token/)
    assert.equal(((await boss.ask('me')).json as Me).step, 'in')
    assert.equal((await boss.ask('settings')).status, 200)
    // A confirmed factor is not replaced by whoever has the password.
    const thief = desk(url)
    const second = await thief.ask('enter', 'POST', { email: BOSS, password: PASSWORD })
    assert.equal((second.json as Me).step, 'verify')
    assert.equal(code(await thief.ask('factor', 'POST', {})), '409 enrolled')
    assert.equal(code(await thief.ask('settings')), '403 second_factor')
    // As on Supabase, the new sign-in with its code ends the other ones.
    await thief.enter(supabase, BOSS)
    assert.equal(code(await boss.ask('settings')), '403 no_owner')
  },
)
test('guessing the code or the password is braked', options, async (t) => {
  const { url, supabase } = await world(t, psql)
  owner(supabase, psql, BOSS)
  const boss = desk(url)
  await boss.ask('enter', 'POST', { email: BOSS, password: PASSWORD })
  const { secret } = (await boss.ask('factor', 'POST', {})).json as Enrolment
  for (let n = 0; n < 5; n++)
    assert.equal(code(await boss.ask('verify', 'POST', { code: '000000' })), '401 wrong')
  // Now even the right code waits, from this browser and from any other.
  assert.equal(code(await boss.ask('verify', 'POST', { code: totp(secret) })), '429 too_soon')
  const guesser = desk(url)
  for (let n = 0; n < 5; n++)
    assert.equal(
      code(await guesser.ask('enter', 'POST', { email: BOSS, password: `guess ${n}` })),
      '401 wrong',
    )
  const asked = supabase.asked.length
  // Five wrong tries for one address in a quarter of an hour: the right password waits too, wherever it comes from.
  assert.equal(code(await guesser.ask('enter', 'POST', { email: BOSS, password: PASSWORD })), '429 too_soon')
  assert.equal(
    code(await desk(url).ask('enter', 'POST', { email: BOSS, password: PASSWORD })),
    '429 too_soon',
  )
  assert.equal(supabase.asked.length, asked, 'a braked try still reached the project')
})
test('every wrong person is refused at every call, whatever they hold', options, async (t) => {
  const { url, supabase } = await world(t, psql)
  owner(supabase, psql, BOSS)
  const every = async (who: string, one: ReturnType<typeof desk>, wanted: string) => {
    for (const [method, path, body] of CALLS)
      assert.equal(code(await one.ask(path, method, body)), wanted, `${who}: ${method} ${path}`)
  }
  await every('nobody', desk(url), '401 sign_in')
  // A person signed in to the app, with the app's cookies and none of the console's.
  const ana = desk(url)
  await ana.browser.signIn(supabase, ANA)
  await every('a person of the app', ana, '401 sign_in')
  // The same person, with her own good token put where the console's cookie goes.
  const hers = ana.browser.jar.get('kucino-in') ?? ''
  assert.match(hers, /^eyJ/)
  ana.browser.jar.set('kucino-owner', hers)
  await every('a person with her token as the cookie', ana, '403 second_factor')
  assert.equal(code(await ana.ask('me')), '403 no_owner')
  assert.equal(code(await ana.ask('factor', 'POST', {})), '403 no_owner')
  // A person who set up a second factor of her own: the server lets the call through, the database does not.
  const [session] = psql(`select id from auth.sessions where user_id = '${supabase.id(ANA)}'`)
    .trim()
    .split('\n')
  const strong = { sub: supabase.id(ANA), email: ANA, session_id: session, aal: 'aal2' }
  ana.browser.jar.set('kucino-owner', supabase.token(strong))
  await every('a person with a second factor', ana, '403 no_owner')
  assert.equal(code(await ana.ask('me')), '403 no_owner')
  // An owner whose token says the second factor was given, signed by somebody else.
  const boss = supabase.id(BOSS)
  const forger = desk(url)
  forger.browser.jar.set(
    'kucino-owner',
    supabase.token({ sub: boss, email: BOSS, aal: 'aal2' }, {}, 'a secret'),
  )
  await every('a forged token', forger, '401 sign_in')
  // An owner's token of the right level that belongs to no sign-in that is still there.
  const stale = desk(url)
  stale.browser.jar.set(
    'kucino-owner',
    supabase.token({ sub: boss, email: BOSS, session_id: session, aal: 'aal2' }),
  )
  await every('an owner with the sign-in of another', stale, '403 no_owner')
  // Two cookies of one name are nobody.
  const inside = await desk(url).enter(supabase, BOSS)
  const twice = `kucino-owner=${inside.token()}; kucino-owner=${inside.token()}`
  assert.equal(code(await desk(url).ask('people', 'GET', undefined, { cookie: twice })), '401 sign_in')
  assert.equal(
    count('select count(*) from private.settings') + count('select count(*) from private.plans'),
    0,
  )
  assert.equal(count(`select count(*) from auth.users where email = '${ANA}'`), 1)
})
test(
  'an owner who was taken off the table, or who left, opens nothing with the token they still hold',
  options,
  async (t) => {
    const { url, supabase } = await world(t, psql)
    const boss = owner(supabase, psql, BOSS)
    owner(supabase, psql, 'second@example.test')
    const inside = await desk(url).enter(supabase, BOSS)
    assert.equal((await inside.ask('people')).status, 200)
    psql(`delete from private.owners where user_id = '${boss}'`)
    for (const [method, path, body] of CALLS)
      assert.equal(code(await inside.ask(path, method, body)), '403 no_owner', `removed: ${method} ${path}`)
    assert.equal(code(await inside.ask('me')), '403 no_owner')
    // And the password no longer leads anywhere: the answer of a wrong one.
    assert.equal(code(await desk(url).ask('enter', 'POST', { email: BOSS, password: PASSWORD })), '401 wrong')

    const other = await desk(url).enter(supabase, 'second@example.test')
    const kept = other.token()
    const left = await other.ask('leave', 'POST', {})
    assert.deepEqual(left.json, { left: true, ended: true })
    assert.match(left.cookies[0] ?? '', /^kucino-owner=; Path=\/owner\/v1; .*Max-Age=0$/)
    assert.equal(code(await other.ask('people')), '401 sign_in')
    // A copy of the cookie from before, good for the rest of its hour by its signature alone.
    const copy = desk(url)
    copy.browser.jar.set('kucino-owner', kept)
    for (const [method, path, body] of CALLS)
      assert.equal(code(await copy.ask(path, method, body)), '403 no_owner', `left: ${method} ${path}`)
  },
)
