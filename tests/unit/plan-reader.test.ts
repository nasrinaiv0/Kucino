import assert from 'node:assert/strict'
import test from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { modelReader, type Reason } from '../../apps/api/model-reader.ts'
import { Planner } from '../../apps/api/plans.ts'
import { readerFor, rules } from '../../apps/api/reader.ts'
import type { PlanRequest } from '../../packages/contracts/plan.ts'

const base: PlanRequest = {
  budget: { amount_minor: 50_000, currency: 'PHP' },
  adults: 2,
  kids: 1,
  meal: 'dinner',
  origin: 'any',
  place: 'PH',
  hour: 18,
  locale: 'en',
  avoid: [],
  allergies: [],
  like: [],
  balance: false,
  prices: {},
  meat: null,
  menu: {},
  sort: 'value',
}
const nothing = {
  meal: null,
  whole_day: false,
  whole_week: false,
  origin: null,
  adults: null,
  kids: null,
  leave_out: [],
  at_home: [],
  likes: [],
  not_known: [],
  allergy: false,
  balanced: null,
  certified_diet: false,
  cheaper: false,
  another_dish: false,
  use_what_is_home: false,
}
type Sent = { url: string; headers: Headers; body: Record<string, unknown> }
/** What the Messages API sends back for an answer, so no request ever leaves this process. */
const said = (answer: unknown, stop = 'end_turn', status = 200) =>
  new Response(
    JSON.stringify(
      status === 200
        ? {
            id: 'msg_stand_in',
            type: 'message',
            role: 'assistant',
            model: 'stand-in',
            content: [{ type: 'text', text: typeof answer === 'string' ? answer : JSON.stringify(answer) }],
            stop_reason: stop,
            stop_sequence: null,
            usage: { input_tokens: 1, output_tokens: 1 },
          }
        : { type: 'error', error: { type: 'stand_in_error', message: 'no' } },
    ),
    { status, headers: { 'content-type': 'application/json' } },
  )
/** A planner whose model reader talks to a stand-in for the network. */
function standIn(reply: (signal: AbortSignal | null) => Response | Promise<Response>, timeout = 2000) {
  const sent: Sent[] = []
  const reasons: Reason[] = []
  const reader = modelReader({
    model: 'stand-in-model',
    key: 'not-a-real-key',
    timeout,
    report: (reason) => reasons.push(reason),
    fetch: async (input, init) => {
      sent.push({
        url: String(input instanceof Request ? input.url : input),
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body)),
      })
      return reply(init?.signal ?? null)
    },
  })
  const planner = new Planner(readCandidates, reader)
  const plan = (over: Partial<PlanRequest>) => planner.plan({ ...base, ...over })
  return { sent, reasons, plan }
}
const yes = { allow: 'anthropic' } as const

test('a model reads only where the owner set both the switch and a key', () => {
  assert.equal(readerFor({}), rules)
  assert.equal(readerFor({ KUCINO_READER: 'model' }), rules)
  assert.equal(readerFor({ ANTHROPIC_API_KEY: 'not-a-real-key' }), rules)
  assert.equal(readerFor({ KUCINO_READER: 'rules', ANTHROPIC_API_KEY: 'not-a-real-key' }), rules)
  // Nor without a model's name: which one to pay for is never assumed.
  assert.equal(readerFor({ KUCINO_READER: 'model', ANTHROPIC_API_KEY: 'not-a-real-key' }), rules)
  const on = readerFor({
    KUCINO_READER: 'model',
    KUCINO_READER_MODEL: 'any-model',
    ANTHROPIC_API_KEY: 'not-a-real-key',
  })
  assert.deepEqual([on.kind, on.provider], ['model', 'anthropic'])
})
test('with the person’s yes, a model reads what the rules cannot, and the plan says who read it', async () => {
  const line = 'my daughter cannot eat prawns, it is me, my wife and our two little ones'
  const { sent, reasons, plan } = standIn(() =>
    said({ ...nothing, leave_out: ['prawns'], adults: 2, kids: 2 }),
  )
  const found = await plan({ text: line, ...yes })
  assert.deepEqual([found.reader, found.model], ['model', { provider: 'anthropic', failed: false }])
  assert.deepEqual([found.request.adults, found.request.kids], [2, 2])
  assert.ok(found.understood?.avoid?.some(({ word, ids }) => word === 'prawns' && ids.includes('shrimp')))
  assert.ok(found.request.avoid.includes('shrimp'))
  assert.ok(found.dishes.length > 0 && !found.dishes.some((dish) => dish.recipeId === 'pancit'))
  // The budget is not the model's to read, and every amount is still the server's own.
  assert.equal(found.request.budget?.amount_minor, 50_000)
  assert.deepEqual(reasons, [])
  // One request, to the provider, with the line, the food names, and nothing about the person.
  assert.equal(sent.length, 1)
  const [{ url, headers, body }] = sent as [Sent]
  assert.ok(new URL(url).pathname.endsWith('/v1/messages'))
  assert.equal(headers.get('authorization'), 'Bearer not-a-real-key')
  assert.equal(headers.get('cookie'), null)
  assert.deepEqual(body.messages, [{ role: 'user', content: line }])
  assert.equal(body.model, 'stand-in-model')
  assert.deepEqual(
    Object.keys(body).sort(),
    ['max_tokens', 'messages', 'model', 'output_config', 'system'].sort(),
  )
  const whole = JSON.stringify(body)
  assert.ok(whole.includes('pork') && whole.includes('baboy') && whole.includes('maiale'))
  for (const secret of ['50000', '500.00', 'session', 'profile', 'household', 'cookie', 'price_minor', '₱'])
    assert.ok(!whole.includes(secret), secret)
  assert.ok((body.max_tokens as number) <= 2048)
})
test('without the person’s yes, or with nothing typed, nothing is sent', async () => {
  const { sent, plan } = standIn(() => said(nothing))
  const unasked = await plan({ text: '800 for 4, lunch' })
  assert.deepEqual([unasked.reader, unasked.model], ['rules', { provider: 'anthropic', failed: false }])
  assert.equal(unasked.request.budget?.amount_minor, 80_000)
  const silent = await plan({ ...yes })
  assert.deepEqual([silent.reader, silent.understood], ['rules', null])
  assert.equal(sent.length, 0)
  // A server that runs no model offers none, whatever the page sends.
  const plain = await new Planner(readCandidates, rules).plan({ ...base, text: '800 for 4', ...yes })
  assert.deepEqual([plain.reader, 'model' in plain], ['rules', false])
})
test('whatever goes wrong, the fixed rules read the line and the plan says so', async () => {
  const line = '800 for 4, lunch, no pork'
  const cases: [Reason, () => Response | Promise<Response>][] = [
    ['refused', () => said(nothing, 'refusal')],
    ['invalid', () => said('I think they want lunch.')],
    ['invalid', () => said(nothing, 'max_tokens')],
    ['invalid', () => said(nothing, 'schema_enforcement_failed')],
    // A food the server did not list, a number where none belongs, a word nobody typed.
    ['invalid', () => said({ ...nothing, leave_out: ['unicorn'] })],
    ['invalid', () => said({ ...nothing, budget: 99_999 })],
    ['invalid', () => said({ ...nothing, adults: 400 })],
    ['invalid', () => said({ ...nothing, not_known: ['cilantro'] })],
    ['denied', () => said(null, 'end_turn', 401)],
    ['error', () => said(null, 'end_turn', 429)],
    ['error', () => said(null, 'end_turn', 500)],
    ['error', () => Promise.reject(new TypeError('fetch failed'))],
  ]
  for (const [reason, reply] of cases) {
    const { sent, reasons, plan } = standIn(reply)
    const found = await plan({ text: line, ...yes })
    assert.deepEqual([found.reader, found.model], ['rules', { provider: 'anthropic', failed: true }], reason)
    assert.deepEqual(reasons, [reason])
    // No second try: one request, then the rules.
    assert.equal(sent.length, 1, reason)
    assert.deepEqual(
      [found.request.budget?.amount_minor, found.request.adults, found.meal],
      [80_000, 4, 'lunch'],
    )
    assert.ok(found.request.avoid.includes('pork') && found.dishes.length > 0)
  }
})
test('a model that takes too long is not waited for', async () => {
  const hung = (signal: AbortSignal | null) =>
    new Promise<Response>((_, reject) =>
      signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
    )
  const { reasons, plan } = standIn(hung, 40)
  const found = await plan({ text: '800 for 4, lunch', ...yes })
  assert.deepEqual([found.reader, found.model?.failed, reasons], ['rules', true, ['timeout']])
  assert.equal(found.request.budget?.amount_minor, 80_000)
})
test('a model never removes a caution, never changes a count the rules read, and never names money', async () => {
  const calm = { ...nothing, adults: 9, kids: 9, meal: 'breakfast' }
  const { plan } = standIn(() => said(calm))
  const found = await plan({ text: 'allergic to peanuts, halal, 700 for 2', ...yes, budget: null })
  const read = found.understood
  assert.deepEqual([read?.allergy, read?.uncertified], [true, true])
  assert.deepEqual([read?.allergens, found.request.allergies], [['peanut'], ['peanut']])
  assert.ok(read?.avoid?.some(({ word }) => word === 'pork'))
  assert.deepEqual([found.request.adults, found.request.kids], [2, 0])
  assert.equal(found.request.budget?.amount_minor, 70_000)
  // What the rules did not read, the model may add.
  assert.equal(found.meal, 'breakfast')
  // An allergy the rules could not place stays unplaced, even if the model names a food for it.
  const vague = standIn(() => said({ ...nothing, allergy: true, leave_out: ['peanuts'] }))
  const asked = await vague.plan({ text: 'my son has an allergy', ...yes })
  assert.deepEqual([asked.reader, asked.unclear, asked.dishes, asked.suggestions], ['model', true, [], []])
  // And an allergy only the model saw, with a food nobody knows, stops the suggestions too.
  const unknown = standIn(() => said({ ...nothing, allergy: true, not_known: ['durian'] }))
  const stopped = await unknown.plan({ text: 'durian makes my throat close', ...yes })
  assert.deepEqual([stopped.unclear, stopped.dishes], [true, []])
  assert.deepEqual(stopped.understood?.unknown, ['durian'])
})
test('a model may place an allergy, a favourite and a wish for balance, by the names it was given', async () => {
  const { sent, plan } = standIn(() =>
    said({ ...nothing, allergy: true, leave_out: ['coconut'], likes: ['chicken'], balanced: true }),
  )
  const found = await plan({
    text: 'coconut makes my son itch, he eats chicken all day, keep it even',
    ...yes,
  })
  assert.deepEqual(
    [found.request.allergies, found.request.like, found.request.balance, found.unclear],
    [['coconut'], ['chicken'], true, false],
  )
  assert.ok(!found.dishes.some((dish) => dish.recipeId === 'adobo'))
  // It is told what the foods are called, and never what this person is allergic to already.
  const again = await plan({ text: 'coconut again', allergies: ['egg'], ...yes })
  assert.deepEqual(again.request.allergies, ['egg', 'coconut'])
  assert.deepEqual(sent[1]?.body.system, sent[0]?.body.system)
  assert.deepEqual(sent[1]?.body.messages, [{ role: 'user', content: 'coconut again' }])
})
test('a model may see that a whole week or a snack is meant', async () => {
  const { sent, plan } = standIn(() => said({ ...nothing, whole_week: true, meal: 'snack' }))
  const line = 'something sweet for every afternoon until Sunday comes round'
  const found = await plan({ text: line, ...yes })
  assert.deepEqual([found.understood, found.meal], [{ week: true, meal: 'snack' }, 'snack'])
  assert.match(JSON.stringify(sent[0]?.body.output_config), /"required":\[[^\]]*"whole_week"/)
  // A week the rules read stays, whatever the model says.
  const { plan: missed } = standIn(() => said(nothing))
  assert.equal((await missed({ text: 'plan my whole week', ...yes })).understood?.week, true)
})
test('what a model says is at home ranks the dishes, and a diet it names leaves pork out', async () => {
  const { plan } = standIn(() =>
    said({ ...nothing, at_home: ['chicken', 'rice', 'garlic', 'meat'], certified_diet: true }),
  )
  const found = await plan({
    text: 'we keep to our faith; chicken, rice and garlic are in the kitchen',
    ...yes,
  })
  assert.equal(found.request.sort, 'home')
  // A group such as "meat" is not something to have at home, so it is passed over.
  assert.deepEqual(
    found.understood?.home?.map(({ word }) => word),
    ['chicken', 'rice', 'garlic'],
  )
  assert.ok(found.understood?.uncertified && found.request.avoid.includes('pork'))
  assert.ok(!found.dishes.some((dish) => dish.recipeId === 'sinigang'))
})
test('the typed line is never written down', async (t) => {
  const line = 'zebra-crossing-9417 for dinner'
  const written: string[] = []
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const)
    t.mock.method(console, level, (...parts: unknown[]) => written.push(parts.map(String).join(' ')))
  // The default report is used here, so what it writes is seen.
  const reader = modelReader({
    model: 'stand-in-model',
    key: 'not-a-real-key',
    fetch: async () => said(null, 'end_turn', 500),
  })
  const found = await new Planner(readCandidates, reader).plan({ ...base, text: line, ...yes })
  assert.equal(found.model?.failed, true)
  assert.equal(written.length, 1)
  assert.match(written[0] ?? '', /\(error\)$/)
  for (const entry of written) assert.ok(!entry.includes('zebra') && !entry.includes('9417'))
  assert.ok(!JSON.stringify(found).includes('zebra'))
})
