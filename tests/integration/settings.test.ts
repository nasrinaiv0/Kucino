/**
 * The owner's settings as the app's server applies them: read from the project with the
 * publishable key, never waited for, and held to by the server itself. Against the stand-in.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import type { PlansTold } from '../../packages/contracts/plan-of.ts'
import { DEFAULTS, type Settings } from '../../packages/contracts/settings.ts'
import { type StandIn, standIn } from './supabase.ts'
import { type Heard, kucino, projectOf, visitor } from './visitor.ts'

const ANA = 'ana@kucino.test'
const DAY = 86_400_000
type Card = { id: string; version: string }
type Opened = { settings?: Settings; plans?: PlansTold; cards: Card[] }
const code = (answer: Heard) => `${answer.status} ${(answer.json as { code?: string } | null)?.code ?? ''}`
type After = { after: (done: () => void) => void }

/** A project where the owner set this, and a Kucino server that has read it. */
async function set(t: After, settings: Record<string, unknown>, clock?: () => number) {
  const supabase = await standIn()
  t.after(supabase.close)
  supabase.memory.owner.settings = settings
  const url = await kucino(t, projectOf(supabase), clock)
  const browser = visitor(url)
  // The first answer may come before the project's: nobody waits for it.
  for (let tries = 0; tries < 50; tries++) {
    if (supabase.asked.some(({ path }) => path === '/rest/v1/rpc/kucino_settings')) break
    await sleep(20)
  }
  await sleep(30)
  const opened = (await browser.open()) as unknown as Opened
  return { supabase, url, browser, opened }
}
const heart = (browser: ReturnType<typeof visitor>, { id, version }: Card) =>
  browser.ask(`/v1/me/bookmarks/${id}`, 'PUT', { version })
const begin = (browser: ReturnType<typeof visitor>, { id, version }: Card) =>
  browser.ask(
    '/v1/cooking-sessions',
    'POST',
    { recipeId: id, version, portions: '2', locale: 'en' },
    { 'idempotency-key': randomUUID() },
  )
const plan = (supabase: StandIn, email: string, until: string | null, source = 'gift') =>
  supabase.memory.owner.plans.set(supabase.id(email) ?? '', { source, until })

test('with nothing set, and on a project without these functions, Kucino is as it was', async (t) => {
  const { opened, browser, supabase } = await set(t, {})
  assert.deepEqual(opened.settings, DEFAULTS)
  assert.deepEqual(opened.plans, { required: false, freeDays: 7, known: null })
  assert.ok(opened.cards.length >= 12)
  // The settings were asked for with the publishable key alone: no token went with it.
  await browser.signIn(supabase, ANA)
  // Signed in while nobody needs a plan: no limit at all.
  for (const card of opened.cards.slice(0, 12))
    assert.equal((await heart(browser, card)).status, 200, card.id)

  const old = await standIn()
  t.after(old.close)
  old.refuse.set('/rest/v1/rpc/', 404)
  const url = await kucino(t, projectOf(old))
  const there = visitor(url)
  await sleep(150)
  const before = (await there.signIn(old, ANA)) as unknown as Opened
  assert.deepEqual(before.settings, DEFAULTS)
  assert.deepEqual(before.plans, { required: false, freeDays: 7, known: null })
  for (const card of before.cards.slice(0, 3)) assert.equal((await heart(there, card)).status, 200, card.id)
  assert.equal((await begin(there, before.cards[0] ?? { id: '', version: '' })).status, 201)
})
test('a hidden dish is not served to anybody, and what is no dish is dropped from the lists', async (t) => {
  const dishes = {
    hidden: ['adobo', 'pad_thai', 'no_such_dish'],
    premium: [],
    picks: ['sinigang', 'nope'],
  }
  const { opened, browser, supabase, url } = await set(t, { dishes })
  assert.deepEqual(opened.settings?.dishes, {
    hidden: ['adobo', 'pad_thai'],
    premium: [],
    picks: ['sinigang'],
  })
  assert.ok(!opened.cards.some((card) => card.id === 'adobo'))
  const all = (await visitor(url).ask('/v1/recipes')).json as Card[]
  const cards = (await fetch(`${url}/v1/recipes`).then((answer) => answer.json())) as Card[]
  assert.ok(!all.some((card) => card.id === 'adobo') && !cards.some((card) => card.id === 'adobo'))
  const adobo = { id: 'adobo', version: 'wikibooks.4630209.1' }
  const asks = [
    `/v1/recipes/adobo/versions/${adobo.version}`,
    `/v1/recipes/adobo/versions/${adobo.version}/scene`,
    '/v1/menu/adobo?locale=en',
    '/v1/menu/pad_thai?locale=en',
  ]
  for (const path of asks) assert.equal(code(await browser.ask(path)), '404 unavailable', path)
  await browser.signIn(supabase, ANA)
  for (const path of asks)
    assert.equal(code(await browser.ask(path)), '404 unavailable', `signed in: ${path}`)
  assert.equal(code(await begin(browser, adobo)), '404 unavailable')
  // The budget plan is made of the dishes that are left.
  const other = opened.cards[0]
  assert.equal((await browser.ask(`/v1/recipes/${other?.id}/versions/${other?.version}`)).status, 200)
  const wish = {
    ...{ budget: { amount_minor: 200_000, currency: 'PHP' }, adults: 2, kids: 0, meal: 'dinner' },
    ...{ origin: 'PH', place: 'PH', hour: 18, locale: 'en', avoid: [], prices: {}, meat: null, menu: {} },
    sort: 'value',
  }
  const planned = await browser.ask('/v1/plans/generate', 'POST', wish)
  assert.equal(planned.status, 200, planned.text)
  assert.doesNotMatch(planned.text, /"adobo"/)
  // The same wish where nothing is hidden does offer it.
  const open = await set(t, {})
  assert.match((await open.browser.ask('/v1/plans/generate', 'POST', wish)).text, /"adobo"/)
})
test('a part that is switched off answers unavailable, and a page from before still opens', async (t) => {
  const parts = { chat: false, planner: false, hearts: false, voice: 'no' }
  const { opened, browser, supabase } = await set(t, { parts })
  assert.deepEqual(opened.settings?.parts, { ...DEFAULTS.parts, chat: false, planner: false, hearts: false })
  const card = opened.cards[0] ?? { id: '', version: '' }
  const closed = async (who: string) => {
    assert.equal(code(await browser.ask('/v1/plans/generate', 'POST', {})), '404 unavailable', who)
    assert.equal(code(await browser.ask('/v1/plans/week', 'POST', {})), '404 unavailable', who)
    assert.equal(code(await heart(browser, card)), '404 unavailable', who)
    assert.equal(code(await browser.ask(`/v1/me/bookmarks/${card.id}`, 'DELETE')), '404 unavailable', who)
    assert.deepEqual((await browser.ask('/v1/me/bookmarks')).json, [], who)
    assert.deepEqual((await browser.ask('/v1/popular')).json, [], who)
    // Cooking is no part that can be switched off.
    assert.equal((await begin(browser, card)).status, 201, who)
  }
  await closed('not signed in')
  await browser.signIn(supabase, ANA)
  await closed('signed in')
  assert.equal(code(await browser.ask('/v1/me/week', 'PUT', { revision: 0, days: {} })), '404 unavailable')
  assert.equal(code(await browser.ask('/v1/me/week')), '404 unavailable')
})
test('without a plan the owner’s limits hold, on the server too', async (t) => {
  const { opened, browser, supabase } = await set(t, { limits: { hearts: 2, days: 1 } })
  const [a, b, c] = opened.cards as [Card, Card, Card]
  assert.equal((await heart(browser, a)).status, 200)
  assert.equal((await heart(browser, b)).status, 200)
  assert.equal(code(await heart(browser, c)), '422 too_many')
  // What was kept stays, can be kept again, and can be given up.
  assert.equal((await heart(browser, a)).status, 200)
  assert.equal((await browser.ask(`/v1/me/bookmarks/${a.id}`, 'DELETE')).status, 200)
  assert.equal((await heart(browser, c)).status, 200)
  // Signed in, while plans are not required: no limit.
  await browser.signIn(supabase, ANA)
  for (const card of [a, b, c]) assert.equal((await heart(browser, card)).status, 200)
  const days = { '2027-01-04': { dinner: 'adobo' }, '2027-01-05': { dinner: 'adobo' } }
  assert.equal((await browser.ask('/v1/me/week', 'PUT', { revision: 0, days })).status, 200)
})
test('once plans are required: limits signed in too, a plan lifts them, and after the free days a plan is needed', async (t) => {
  const settings = { limits: { hearts: 2, days: 1 }, plans: { required: true, freeDays: 7 } }
  const { opened, browser, supabase } = await set(t, settings)
  assert.deepEqual(opened.plans, { required: true, freeDays: 7, known: null })
  const [a, b, c, d] = opened.cards as [Card, Card, Card, Card]
  const told = (await browser.signIn(supabase, ANA)) as unknown as Opened
  const known = told.plans?.known
  assert.deepEqual(known?.plan, { kind: 'free', source: null, until: null })
  assert.ok(known && Math.abs(known.joined - Date.now()) < 5000 && Math.abs(known.at - Date.now()) < 5000)
  assert.equal((await heart(browser, a)).status, 200)
  assert.equal((await heart(browser, b)).status, 200)
  assert.equal(code(await heart(browser, c)), '422 too_many')
  const two = { '2027-01-04': { dinner: 'adobo' }, '2027-01-05': { dinner: 'adobo' } }
  assert.equal(code(await browser.ask('/v1/me/week', 'PUT', { revision: 0, days: two })), '422 too_many')
  const one = { '2027-01-04': { dinner: 'adobo' } }
  assert.equal((await browser.ask('/v1/me/week', 'PUT', { revision: 0, days: one })).status, 200)

  // A gift from the owner: no limit, as soon as the page opens again.
  plan(supabase, ANA, new Date(Date.now() + 30 * DAY).toISOString())
  const gifted = (await browser.open()) as unknown as Opened
  assert.equal(gifted.plans?.known?.plan.kind, 'premium')
  assert.equal((await heart(browser, c)).status, 200)
  assert.equal((await browser.ask('/v1/me/week', 'PUT', { revision: 1, days: two })).status, 200)

  // The gift has ended, and the account is older than the free days.
  plan(supabase, ANA, new Date(Date.now() - DAY).toISOString())
  supabase.memory.owner.joined.set(supabase.id(ANA) ?? '', new Date(Date.now() - 8 * DAY).toISOString())
  const over = (await browser.open()) as unknown as Opened
  assert.deepEqual(over.plans?.known?.plan, { kind: 'free', source: null, until: null })
  assert.equal(code(await heart(browser, d)), '403 plan_needed')
  const three = { ...two, '2027-01-06': { dinner: 'adobo' } }
  assert.equal(code(await browser.ask('/v1/me/week', 'PUT', { revision: 2, days: three })), '403 plan_needed')
  // Everything that was kept stays within reach, can be given up, and cooking is never cut off.
  assert.equal(((await browser.ask('/v1/me/bookmarks')).json as unknown[]).length, 3)
  assert.equal((await browser.ask('/v1/me/week')).status, 200)
  assert.equal((await browser.ask(`/v1/me/bookmarks/${a.id}`, 'DELETE')).status, 200)
  assert.equal((await browser.ask('/v1/me/week', 'PUT', { revision: 2, days: one })).status, 200)
  assert.equal((await begin(browser, a)).status, 201)
  assert.equal((await browser.ask('/v1/me/cooking-history')).status, 200)
  // Signing out and deleting the account stay possible.
  assert.equal((await browser.ask('/v1/account', 'DELETE')).status, 200)
})
test('a dish that is only for a plan is served to whoever has one, and nobody is refused by an outage', async (t) => {
  let now = Date.now()
  const settings = { dishes: { hidden: [], premium: ['adobo'], picks: [] } }
  const { opened, browser, supabase, url } = await set(t, settings, () => now)
  const adobo = opened.cards.find((card) => card.id === 'adobo') ?? { id: '', version: '' }
  const other = opened.cards.find((card) => card.id !== 'adobo') ?? { id: '', version: '' }
  const recipe = `/v1/recipes/adobo/versions/${adobo.version}`
  assert.equal(code(await browser.ask(recipe)), '403 plan_needed')
  assert.equal(code(await browser.ask(`${recipe}/scene`)), '403 plan_needed')
  assert.equal(code(await browser.ask('/v1/menu/adobo?locale=en')), '403 plan_needed')
  assert.equal(code(await begin(browser, adobo)), '403 plan_needed')
  assert.equal((await browser.ask(`/v1/recipes/${other.id}/versions/${other.version}`)).status, 200)
  await browser.signIn(supabase, ANA)
  assert.equal(code(await browser.ask(recipe)), '403 plan_needed')
  plan(supabase, ANA, null, 'apple')
  await browser.open()
  assert.equal((await browser.ask(recipe)).status, 200)
  assert.equal((await begin(browser, adobo)).status, 201)
  // The project goes away. What it said last holds for three days, and is never taken for "no plan".
  supabase.down = true
  now += 2 * DAY
  assert.equal((await visitor(url).ask(`/v1/recipes/${other.id}/versions/${other.version}`)).status, 200)
  const held = await browser.ask(recipe)
  assert.ok(['200 ', '503 accounts_unavailable'].includes(code(held)), code(held))
  now += 2 * DAY
  assert.equal(code(await browser.ask(recipe)), '503 accounts_unavailable')
})
test('nobody waits for the project: asleep or away, the last good settings hold, and before any, the built-in ones', async (t) => {
  let now = Date.now()
  const { supabase, url, opened } = await set(
    t,
    { parts: { chat: false }, limits: { hearts: 5, days: 2 } },
    () => now,
  )
  assert.equal(opened.settings?.parts.chat, false)
  supabase.asleep = true
  const asked = supabase.asked.length
  for (let minute = 1; minute <= 3; minute++) {
    now += 61_000
    const began = performance.now()
    const again = (await visitor(url).open()) as unknown as Opened
    assert.ok(performance.now() - began < 1500, 'somebody waited for the project')
    assert.deepEqual(again.settings?.limits, { hearts: 5, days: 2 })
    assert.equal(again.settings?.parts.chat, false)
  }
  // Asked again behind the answers, and at most once a minute.
  const more = supabase.asked.length - asked
  assert.ok(more >= 1 && more <= 3, String(more))

  const sleeping = await standIn()
  t.after(sleeping.close)
  sleeping.asleep = true
  const cold = await kucino(t, projectOf(sleeping))
  const began = performance.now()
  const first = (await visitor(cold).open()) as unknown as Opened
  assert.ok(performance.now() - began < 1500)
  assert.deepEqual(first.settings, DEFAULTS)
  // An answer that is no settings changes nothing.
  const odd = await standIn()
  t.after(odd.close)
  odd.memory.owner.settings = ['parts'] as unknown as Record<string, unknown>
  const strange = await kucino(t, projectOf(odd))
  await sleep(150)
  assert.deepEqual(((await visitor(strange).open()) as unknown as Opened).settings, DEFAULTS)
})
