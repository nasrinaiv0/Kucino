/**
 * What the third independent review found in the door of accounts: a failure that concerns one
 * address, or one person's sign-in, was taken for a failure of the whole project, and somebody who
 * could bring one about kept everybody else out. Each as the journey it took.
 * Against the stand-in (tests/integration/supabase.ts). No real project is anywhere near this.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { type StandIn, standIn } from './supabase.ts'
import { kucino, projectOf, visitor } from './visitor.ts'

const ANA = 'ana@kucino.test'
const NOBODY = 'nobody@kucino.test'
const BOUNCING = 'bouncing@kucino.test'
const MINUTE = 60_000
const SENT = '200 {"sent":true}'
const NO_MAIL = '503 mail_unavailable'
const AWAY = '503 accounts_unavailable'
const RENEWALS = 'grant_type=refresh_token'
const said = (answer: { status: number; text: string; json: unknown }) =>
  answer.status === 200 ? `200 ${answer.text}` : `${answer.status} ${(answer.json as { code: string }).code}`
const status = (answer: { status: number; json: unknown }) =>
  answer.status === 200 ? '200' : `${answer.status} ${(answer.json as { code: string }).code}`
const calls = (supabase: StandIn, part: string) =>
  supabase.asked.filter(({ path }) => path.includes(part)).length
const code = (url: string, from: string, email: string) =>
  visitor(url, from).ask('/v1/account/code', 'POST', { email })
/** A server with a clock the test moves, and somebody signed in whose token has just run out. */
async function setting(t: { after: (done: () => void) => void }) {
  const supabase = await standIn()
  t.after(supabase.close)
  const clock = { ahead: 0 }
  const url = await kucino(t, projectOf(supabase), () => Date.now() + clock.ahead)
  const expired = async (from: string, email: string) => {
    const page = visitor(url, from)
    supabase.life = 1
    await page.open()
    await page.signIn(supabase, email)
    supabase.life = 3600
    return page
  }
  return { supabase, url, clock, expired }
}

test('one address that cannot be mailed does not keep everybody else from getting a code', async (t) => {
  const { supabase, url, clock } = await setting(t)
  // Twenty minutes: somebody asks for an address the project cannot mail, once a minute and from
  // six places in turn, and each minute another honest person asks for their own.
  const kept: string[] = []
  for (let minute = 0; minute < 20; minute++) {
    supabase.bounce.add(`bouncing${minute}@kucino.test`)
    const bounced = await code(url, `127.0.5.${1 + (minute % 6)}`, `bouncing${minute}@kucino.test`)
    assert.equal(said(bounced), NO_MAIL, `${minute}`)
    const person = `person${minute}@kucino.test`
    const heard = said(await code(url, `127.0.6.${1 + minute}`, person))
    if (heard !== SENT || !supabase.mail.has(person)) kept.push(`${minute}: ${heard}`)
    clock.ahead += MINUTE + 1
  }
  assert.deepEqual(kept, [])
})

test('an outage that somebody brings about tells nothing of an address asked for a moment ago', async (t) => {
  const { supabase, url } = await setting(t)
  supabase.bounce.add(BOUNCING)
  assert.equal(said(await code(url, '127.0.0.1', ANA)), SENT)
  assert.equal(said(await code(url, '127.0.0.2', BOUNCING)), NO_MAIL)
  // Within the minute, from a third place: the address Ana just asked for, and one nobody did.
  const mails = calls(supabase, '/otp')
  const tried = await code(url, '127.0.0.3', ANA)
  const untried = await code(url, '127.0.0.3', NOBODY)
  assert.deepEqual([said(tried), said(untried)], [SENT, SENT])
  // Ana's address got no second mail in her minute, the other one got its own.
  assert.equal(calls(supabase, '/otp'), mails + 1)
})

test('an address that cannot be mailed is answered the same, tried again or kept back', async (t) => {
  const { supabase, url, clock } = await setting(t)
  supabase.bounce.add(BOUNCING)
  assert.equal(said(await code(url, '127.0.0.1', BOUNCING)), NO_MAIL)
  // Within the minute it is not tried again, and the answer is what trying would have given.
  assert.equal(said(await code(url, '127.0.0.2', BOUNCING)), NO_MAIL)
  assert.equal(calls(supabase, '/otp'), 1)
  clock.ahead += MINUTE + 1
  assert.equal(said(await code(url, '127.0.0.3', BOUNCING)), NO_MAIL)
  assert.equal(calls(supabase, '/otp'), 2)
})

test('a project that takes no key of Kucino is not asked again for every address', async (t) => {
  for (const refusal of [401, 404]) {
    const { supabase, url, clock } = await setting(t)
    supabase.refuse.set('/auth/v1/otp', refusal)
    assert.equal(said(await code(url, '127.0.0.1', ANA)), NO_MAIL)
    const both = [await code(url, '127.0.0.2', ANA), await code(url, '127.0.0.2', NOBODY)]
    assert.deepEqual(both.map(said), [NO_MAIL, NO_MAIL], `${refusal}`)
    assert.equal(calls(supabase, '/otp'), 1, `${refusal}`)
    // After a minute one request finds out, and what it finds holds for everybody again.
    supabase.refuse.clear()
    clock.ahead += MINUTE + 1
    const back = [NOBODY, ANA].map((email) => code(url, '127.0.0.3', email))
    assert.deepEqual((await Promise.all(back)).map(said), [SENT, SENT], `${refusal}`)
  }
})

/** What the project may answer to one person's renewal without being away for anybody else. */
const ODD: (number | 'no answer')[] = [409, 403, 422, 500, 'no answer']
for (const odd of ODD)
  test(`one sign-in whose renewal the project answers with ${odd} keeps nobody else waiting`, async (t) => {
    const { supabase, clock, expired } = await setting(t)
    const [victim, bad] = [await expired('127.0.0.1', ANA), await expired('127.0.0.9', 'bad@kucino.test')]
    await sleep(1100)
    const failing = async () => {
      if (odd === 'no answer') supabase.asleep = true
      else supabase.refuse.set('/auth/v1/token', odd)
      const before = calls(supabase, RENEWALS)
      const heard = status(await bad.ask('/v1/me/bookmarks'))
      supabase.asleep = false
      supabase.refuse.clear()
      return { heard, asked: calls(supabase, RENEWALS) - before }
    }
    assert.deepEqual(await failing(), { heard: AWAY, asked: 1 })
    // Somebody else, a moment later: renewed, without waiting for anything.
    assert.equal(status(await victim.ask('/v1/me/bookmarks')), '200')
    // And the failures stay counted against the sign-in that had them: asked for every half
    // minute of a quarter of an hour, it reaches the project six times with the renewal at its
    // sign-in, not thirty.
    let asked = 2
    for (let n = 0; n < (odd === 'no answer' ? 0 : 29); n++) {
      clock.ahead += 30_000
      asked += (await failing()).asked
    }
    assert.ok(asked <= 6, `the project was asked ${asked} times`)
  })

test('renewals that fail for several sign-ins at once are a project that is away', async (t) => {
  const { supabase, clock, expired } = await setting(t)
  const people = []
  for (const n of [1, 2, 3, 4]) people.push(await expired(`127.0.4.${n}`, `person${n}@kucino.test`))
  const last = people.pop()
  assert(last)
  await sleep(1100)
  supabase.refuse.set('/auth/v1/token', 500)
  const before = calls(supabase, RENEWALS)
  for (const page of people) assert.equal(status(await page.ask('/v1/me/bookmarks')), AWAY)
  assert.equal(calls(supabase, RENEWALS), before + 3)
  // Nobody waits four seconds for it now, and the project is left alone for ten.
  assert.equal(status(await last.ask('/v1/me/bookmarks')), AWAY)
  assert.equal(calls(supabase, RENEWALS), before + 3)
  supabase.refuse.clear()
  clock.ahead += 10_001
  assert.equal(status(await last.ask('/v1/me/bookmarks')), '200')
})
