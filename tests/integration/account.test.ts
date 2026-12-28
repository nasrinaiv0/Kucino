/**
 * Signing in by a code, against a stand-in for the owner's project (tests/integration/supabase.ts).
 * No real project, address, key or mail is anywhere near this.
 */
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { adminOf, readProject } from '../../apps/api/account/project.ts'
import { ask } from '../../apps/api/account/wire.ts'
import { ACCOUNT_ERRORS, GUEST } from '../../packages/contracts/account.ts'
import { standIn } from './supabase.ts'
import { kucino, projectOf, visitor } from './visitor.ts'

const ANA = 'ana@kucino.test'
const OWNER = 'owner@kucino.test'
const code = (answer: { json: unknown }) => (answer.json as { code: string }).code
const MINUTE = 60_000

test('without a project there are only guests, and nothing else changes', async (t) => {
  assert.equal(readProject({}), null)
  assert.equal(readProject({ KUCINO_ADMIN_EMAIL: OWNER }), null)
  const guest = visitor(await kucino(t, null))
  const answer = await guest.ask('/v1/demo', 'POST', {})
  const said = answer.json as Record<string, unknown>
  assert.deepEqual([said.person, said.accounts, said.guest], [null, false, GUEST])
  assert.deepEqual(GUEST, { saved: 20, plannedDays: 3 })
  assert.deepEqual(
    answer.cookies.map((one) => one.split('=')[0]),
    ['kucino'],
  )
  guest.profile = String(said.account)
  for (const [path, method] of [
    ['/v1/account/code', 'POST'],
    ['/v1/account/enter', 'POST'],
    ['/v1/account', 'DELETE'],
  ] as const) {
    const refused = await guest.ask(path, method, {})
    assert.deepEqual([refused.status, code(refused)], [404, 'accounts_unavailable'], path)
  }
  assert.equal((await guest.ask('/v1/me/week')).status, 401)
  assert.deepEqual((await guest.ask('/v1/me/bookmarks')).json, [])
})

test('the project is named by its plain https address and a publishable key, or accounts stay off', (t) => {
  const warned: unknown[] = []
  t.mock.method(console, 'warn', (...said: unknown[]) => warned.push(...said))
  const good = {
    KUCINO_SUPABASE_URL: 'https://abcdefgh.supabase.co',
    KUCINO_SUPABASE_KEY: 'sb_publishable_0123456789abcdefghij',
  }
  assert.deepEqual(readProject(good), {
    origin: 'https://abcdefgh.supabase.co',
    key: good.KUCINO_SUPABASE_KEY,
    admin: null,
  })
  assert.equal(readProject({ ...good, KUCINO_ADMIN_EMAIL: '  Owner@Kucino.Test ' })?.admin, OWNER)
  assert.equal(readProject({ ...good, KUCINO_ACCOUNTS: 'off' }), null)
  const secret = `sb_secret_${'x'.repeat(30)}`
  const allPowerful = `e30.${Buffer.from('{"role":"service_role"}').toString('base64url')}.sig`
  const bad = [
    { KUCINO_SUPABASE_URL: 'http://abcdefgh.supabase.co' },
    { KUCINO_SUPABASE_URL: 'https://abcdefgh.supabase.co/rest/v1' },
    { KUCINO_SUPABASE_URL: 'https://user:pass@abcdefgh.supabase.co' },
    { KUCINO_SUPABASE_URL: 'https://abcdefgh.supabase.co:8443' },
    { KUCINO_SUPABASE_URL: 'http://127.0.0.1:5000' },
    { KUCINO_SUPABASE_KEY: secret },
    { KUCINO_SUPABASE_KEY: allPowerful },
  ]
  for (const one of bad)
    assert.equal(readProject({ ...good, ...one }), null, JSON.stringify(Object.keys(one)))
  // Only a local server may be pointed at a stand-in on its own machine.
  assert.equal(
    readProject({ ...good, KUCINO_SUPABASE_URL: 'http://127.0.0.1:5000' }, true)?.origin,
    'http://127.0.0.1:5000',
  )
  assert.equal(warned.length, bad.length)
  assert.doesNotMatch(warned.join(' '), /supabase\.co|sb_|service_role/)
  for (const none of [undefined, '', ' ', 'owner', 'a@b', `${'a'.repeat(250)}@kucino.test`])
    assert.equal(adminOf(none), null)
})

test('a code signs in; the page gets cookies it cannot read, and no token', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase, OWNER), () => Date.now() + ahead)
  const page = visitor(url)
  const guest = await page.open()
  assert.equal(guest.person, null)

  assert.deepEqual((await page.ask('/v1/account/code', 'POST', { email: ` ${ANA.toUpperCase()} ` })).json, {
    sent: true,
  })
  const wrong = await page.ask('/v1/account/enter', 'POST', { email: ANA, code: '00000000' })
  assert.deepEqual([wrong.status, code(wrong), wrong.cookies], [401, 'code_wrong', []])
  // Eight digits at least: six are too few once guesses are counted place by place.
  for (const bad of ['123456', '1234567', '12345678901', '1234567a', ' 12345678'])
    assert.equal((await page.ask('/v1/account/enter', 'POST', { email: ANA, code: bad })).status, 400, bad)

  const mailed = supabase.mail.get(ANA)
  assert.match(mailed ?? '', /^[0-9]{8}$/)
  const entered = await page.ask('/v1/account/enter', 'POST', { email: ANA, code: mailed })
  assert.equal(entered.status, 200, entered.text)
  assert.deepEqual(entered.json, { account: supabase.id(ANA), person: { email: ANA, admin: false } })
  assert.deepEqual(
    entered.cookies.map((one) => one.replace(/=[^;]+/, '=…').replace(/Max-Age=\d+/, 'Max-Age=n')),
    [
      'kucino-in=…; Path=/; HttpOnly; SameSite=Strict; Max-Age=n',
      'kucino-stay=…; Path=/; HttpOnly; SameSite=Strict; Max-Age=n',
    ],
  )
  // The page still says it is the guest: it has to say who it believes it is now.
  assert.equal((await page.ask('/v1/me/bookmarks')).status, 401)
  page.profile = supabase.id(ANA) ?? ''
  const signed = await page.open()
  assert.deepEqual([signed.account, signed.person], [supabase.id(ANA), { email: ANA, admin: false }])
  assert.deepEqual((await page.ask('/v1/me/bookmarks')).json, [])

  // A code is used once. Ten minutes on, the same wrong code is an old one.
  const again = await page.ask('/v1/account/enter', 'POST', { email: ANA, code: mailed })
  assert.deepEqual([again.status, code(again)], [401, 'code_wrong'])
  ahead += 11 * MINUTE
  const old = await page.ask('/v1/account/enter', 'POST', { email: ANA, code: mailed })
  assert.deepEqual([old.status, code(old)], [401, 'code_old'])

  const left = await page.ask('/v1/account/leave', 'POST', {})
  assert.deepEqual([left.status, left.cookies.length, [...page.jar.keys()]], [200, 2, ['kucino']])
  assert.equal((await page.ask('/v1/me/bookmarks')).status, 401)
  page.profile = ''
  const back = await page.open()
  assert.deepEqual([back.person, back.account], [null, guest.account])
  for (const word of ['code_wrong', 'code_old']) assert.ok(ACCOUNT_ERRORS.some((one) => one === word))
})

test('a hosted copy keeps the tokens in __Host- cookies', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const { app } = await import('../../apps/api/server.ts')
  const server = app({ db: ':memory:', hosts: ['kucino.example'], accounts: projectOf(supabase), pace: 20 })
  t.after(() => server.close())
  const answers: string[][] = []
  const res = {
    setHeader: (_: string, value: string[]) => answers.push(value),
    getHeader: () => answers.at(-1),
  }
  const { writeCookies } = await import('../../apps/api/account/cookies.ts')
  // biome-ignore lint/suspicious/noExplicitAny: only the two header calls of an answer are used
  writeCookies(res as any, true, { access: 'aaaaaaaa', refresh: 'bbbbbbbb' }, 3600)
  assert.deepEqual(answers.at(-1), [
    '__Host-kucino-in=aaaaaaaa; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=3600',
    '__Host-kucino-stay=bbbbbbbb; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=5184000',
  ])
})

test('every address gets the same answer in the same time, and only a code makes an admin', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const url = await kucino(t, projectOf(supabase, OWNER), undefined, 200)
  const known = visitor(url)
  await known.open()
  await known.signIn(supabase, 'known@kucino.test')
  // The stand-in is slow for an address it never saw and for the owner's, as a real one might be.
  supabase.slow.set('new@kucino.test', 150).set(OWNER, 90)
  const times: number[] = []
  const answers: string[] = []
  for (const email of ['new@kucino.test', OWNER, 'other@kucino.test']) {
    const began = performance.now()
    const answer = await visitor(url).ask('/v1/account/code', 'POST', { email })
    times.push(performance.now() - began)
    answers.push(`${answer.status} ${answer.text}`)
  }
  assert.deepEqual(new Set(answers), new Set(['200 {"sent":true}']))
  assert.ok(
    Math.max(...times) - Math.min(...times) < 45,
    `the times tell them apart: ${times.map(Math.round)}`,
  )
  assert.ok(Math.min(...times) >= 195, 'the answer comes before its time')

  const owner = visitor(url)
  await owner.open()
  const entered = await owner.ask('/v1/account/enter', 'POST', {
    email: OWNER,
    code: supabase.mail.get(OWNER),
  })
  assert.deepEqual(entered.json, { account: supabase.id(OWNER), person: { email: OWNER, admin: true } })
  owner.profile = supabase.id(OWNER) ?? ''
  assert.deepEqual((await owner.open()).person, { email: OWNER, admin: true })
  assert.deepEqual((await known.open()).person, { email: 'known@kucino.test', admin: false })

  // The owner's address in a token that did not come from a code (a password, were they ever
  // turned on in the dashboard) is a person and no admin. What user_metadata says counts for nothing.
  const session = (page: ReturnType<typeof visitor>) =>
    JSON.parse(Buffer.from((page.jar.get('kucino-in') ?? '').split('.')[1] ?? '', 'base64url').toString())
  const told = async (claims: Record<string, unknown>) => {
    const page = visitor(url)
    page.jar.set('kucino-in', supabase.token(claims))
    page.profile = String(claims.sub)
    return ((await page.ask('/v1/demo', 'POST', {})).json as { person: unknown }).person
  }
  const byPassword = { ...session(owner), amr: [{ method: 'password' }], user_metadata: { admin: true } }
  assert.deepEqual(await told(byPassword), { email: OWNER, admin: false })
  const pretender = {
    ...session(known),
    user_metadata: { email: OWNER, admin: true },
    app_metadata: { admin: true },
  }
  assert.deepEqual(await told(pretender), { email: 'known@kucino.test', admin: false })
})

test('codes are not asked for, or guessed, without end', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  let ahead = 0
  const url = await kucino(t, projectOf(supabase), () => Date.now() + ahead)
  const page = visitor(url)
  assert.equal((await page.ask('/v1/account/code', 'POST', { email: ANA })).status, 200)
  const soon = await page.ask('/v1/account/code', 'POST', { email: ANA })
  assert.deepEqual(
    [soon.status, code(soon), (soon.json as { retryable: boolean }).retryable],
    [429, 'too_soon', true],
  )
  // Five an hour for one address, however long it waits in between.
  for (let n = 0; n < 4; n++) {
    ahead += MINUTE + 1
    assert.equal((await page.ask('/v1/account/code', 'POST', { email: ANA })).status, 200, `${n}`)
  }
  ahead += MINUTE + 1
  assert.equal((await page.ask('/v1/account/code', 'POST', { email: ANA })).status, 429)
  // Ten an hour from one place, whatever the addresses, and counting those that were refused.
  for (let n = 0; n < 3; n++)
    assert.equal((await page.ask('/v1/account/code', 'POST', { email: `p${n}@kucino.test` })).status, 200)
  assert.equal((await page.ask('/v1/account/code', 'POST', { email: 'p9@kucino.test' })).status, 429)
  const before = supabase.asked.filter(({ path }) => path === '/auth/v1/otp').length
  assert.equal(before, 8)

  // Five guesses at one address from one place in a quarter of an hour, and then even the right
  // code has to wait there.
  for (let n = 0; n < 5; n++)
    assert.equal(
      code(await page.ask('/v1/account/enter', 'POST', { email: ANA, code: `1111111${n}` })),
      'code_wrong',
    )
  const right = await page.ask('/v1/account/enter', 'POST', { email: ANA, code: supabase.mail.get(ANA) })
  assert.deepEqual([right.status, code(right)], [429, 'too_soon'])
  assert.equal(supabase.asked.filter(({ path }) => path === '/auth/v1/verify').length, 5)
  ahead += 15 * MINUTE + 1
  assert.equal(
    (await page.ask('/v1/account/enter', 'POST', { email: ANA, code: supabase.mail.get(ANA) })).status,
    200,
  )
})

test('a forged, old or foreign token is nobody', async (t) => {
  const supabase = await standIn()
  const other = await standIn()
  t.after(supabase.close)
  t.after(other.close)
  const url = await kucino(t, projectOf(supabase))
  const ana = visitor(url)
  await ana.open()
  await ana.signIn(supabase, ANA)
  const id = supabase.id(ANA)
  assert.ok(id)
  const real = ana.jar.get('kucino-in') ?? ''
  const [head = '', claims = '', signature = ''] = real.split('.')
  const unsigned = (alg: string) =>
    `${Buffer.from(JSON.stringify({ alg, typ: 'JWT', kid: JSON.parse(Buffer.from(head, 'base64url').toString()).kid })).toString('base64url')}.${claims}`
  const forged: Record<string, string> = {
    'signed by another key': other.token(
      { sub: id, email: ANA, iss: `${supabase.origin}/auth/v1` },
      JSON.parse(Buffer.from(head, 'base64url').toString()),
    ),
    expired: supabase.token({ sub: id, email: ANA, exp: Math.floor(Date.now() / 1000) - 1 }),
    'issued by somebody else': supabase.token({
      sub: id,
      email: ANA,
      iss: 'https://elsewhere.supabase.co/auth/v1',
    }),
    'meant for something else': supabase.token({ sub: id, email: ANA, aud: 'anon' }),
    'of a guest role': supabase.token({ sub: id, email: ANA, role: 'anon' }),
    'without a name': supabase.token({ sub: id, email: ANA, is_anonymous: true }),
    'not signed at all': `${unsigned('none')}.`,
    'signed with the public key as a password': `${unsigned('HS256')}.${createHmac('sha256', supabase.publicPem).update(unsigned('HS256')).digest('base64url')}`,
    'claims changed under a real signature': `${head}.${Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(claims, 'base64url').toString()), sub: '00000000-0000-4000-8000-000000000001' })).toString('base64url')}.${signature}`,
    'not a token': 'aaaaaaaaaaaa',
  }
  const keysAsked = () => supabase.asked.filter(({ path }) => path.endsWith('jwks.json')).length
  const before = keysAsked()
  for (const [what, token] of Object.entries(forged)) {
    const thief = visitor(url)
    thief.jar.set('kucino-in', token)
    thief.profile = id
    for (const path of ['/v1/me/bookmarks', '/v1/me/week', '/v1/cooking-sessions', '/v1/me/cooking-history'])
      assert.equal((await thief.ask(path)).status, 401, `${what}: ${path}`)
    thief.profile = ''
    const opened = (await thief.ask('/v1/demo', 'POST', {})).json as { person: unknown; account: string }
    assert.deepEqual([opened.person, opened.account === id], [null, false], what)
  }
  // A key nobody knows makes the server look once, and not once for every forgery.
  for (let n = 0; n < 5; n++) {
    const thief = visitor(url)
    thief.jar.set('kucino-in', other.token({ sub: id, email: ANA, iss: `${supabase.origin}/auth/v1` }))
    assert.equal(
      (await thief.ask('/v1/me/bookmarks', 'GET', undefined, { 'x-kucino-profile': id })).status,
      401,
    )
  }
  assert.ok(keysAsked() - before <= 1, 'a forger makes the server ask for keys again and again')

  // Somebody signed in who claims to be another person.
  const ben = visitor(url)
  await ben.open()
  await ben.signIn(supabase, 'ben@kucino.test')
  const asAna = await ben.ask('/v1/me/bookmarks', 'GET', undefined, { 'x-kucino-profile': id })
  assert.deepEqual([asAna.status, code(asAna)], [401, 'changed_profile'])
  assert.equal((await ben.ask('/v1/account', 'DELETE', undefined, { 'x-kucino-profile': id })).status, 401)
  assert.equal((await ana.ask('/v1/me/bookmarks')).status, 200)
})

test('a request to the project goes to the project, follows nothing and does not wait for ever', async (t) => {
  const supabase = await standIn()
  t.after(supabase.close)
  const project = projectOf(supabase)
  assert.equal((await ask(project, '/auth/v1/.well-known/jwks.json')).status, 200)
  for (const path of [
    '//elsewhere.example/auth/v1/user',
    'https://elsewhere.example/x',
    '/auth/v1/elsewhere',
  ])
    await assert.rejects(ask(project, path), { code: 'accounts_unavailable', status: 503 }, path)
  const began = performance.now()
  await assert.rejects(ask(project, '/auth/v1/asleep', { limit: 150 }), { code: 'accounts_unavailable' })
  assert.ok(performance.now() - began < 1000)
})
