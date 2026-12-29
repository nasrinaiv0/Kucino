/**
 * What an owner does once inside the console: people, plans, settings, the log. Through the
 * server, with the real tables and functions answering (tests/storage/console.ts).
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Dishes, Log, OwnerPerson, OwnerSettings, People } from '../../packages/contracts/owner.ts'
import { DEFAULTS } from '../../packages/contracts/settings.ts'
import { visitor } from '../integration/visitor.ts'
import { cluster } from './cluster.ts'
import { code, desk, owner, world } from './console.ts'

const { psql, options } = cluster()
const BOSS = 'boss@example.test'
const ANA = 'ana@example.test'
const DAY = 86_400_000
const count = (sql: string) => Number(psql(sql).trim())

test(
  'people are seen by address, dates, plan and counts, and never by what they keep',
  options,
  async (t) => {
    const { url, supabase } = await world(t, psql)
    owner(supabase, psql, BOSS)
    const ana = supabase.make(ANA, 'her own password')
    psql(`set session_replication_role = replica;
    insert into public.hearts (user_id, recipe_id, version, dish) values
      ('${ana}', 'adobo', 'v1', 'adobo'), ('${ana}', 'sinigang', 'v1', 'sinigang');
    insert into public.week_plans (user_id, days) values ('${ana}', '{"2027-01-04":{"dinner":["kare"]}}');
    insert into auth.users (id, email) select gen_random_uuid(), 'crowd' || lpad(n::text, 3, '0') || '@example.test'
      from generate_series(1, 120) n`)
    const boss = await desk(url).enter(supabase, BOSS)
    const first = (await boss.ask('people')).json as People
    assert.equal(first.people.length, 50)
    assert.deepEqual(
      first.people.slice(0, 2).map((one) => one.email),
      [ANA, BOSS],
    )
    const [her, me] = first.people
    assert.deepEqual(
      { ...her, joined: '' },
      {
        ...{ id: ana, email: ANA, joined: '', lastSeen: null, owner: false },
        ...{ plan: 'free', source: null, until: null, hearts: 2, meals: 0 },
      },
    )
    assert.equal(me?.owner, true)
    // Fifty at a time, each once, in the order of the address.
    const all = [...first.people]
    let next = first.next
    while (next) {
      const more = (await boss.ask(`people?after=${next}`)).json as People
      all.push(...more.people)
      next = more.next
    }
    assert.equal(all.length, 122)
    assert.equal(new Set(all.map((one) => one.id)).size, 122)
    assert.deepEqual(
      all.map((one) => one.email),
      all.map((one) => one.email).toSorted(),
    )
    const found = (await boss.ask('people?starts=CROWD01')).json as People
    assert.deepEqual(
      found.people.map((one) => one.email.slice(5, 8)),
      ['010', '011', '012', '013', '014', '015', '016', '017', '018', '019'],
    )
    assert.equal(found.next, null)
    // A search is the start of an address and nothing cleverer.
    for (const starts of ['%', '_na', 'example.test', "ana' or ''='"])
      assert.deepEqual(
        ((await boss.ask(`people?starts=${encodeURIComponent(starts)}`)).json as People).people,
        [],
      )
    for (const bad of [
      'people?after=xx',
      'people?sort=hearts',
      `people?starts=${'a'.repeat(300)}`,
      'people/7',
      'people/x/y/z',
    ])
      assert.ok([400, 404].includes((await boss.ask(bad)).status), bad)
    const one = await boss.ask(`people/${ana}`)
    assert.deepEqual(one.json, her)
    assert.equal(code(await boss.ask('people/00000000-0000-4000-8000-00000000dead')), '404 unavailable')
    // Nothing the console was told says which dishes, which days, or anything of how she eats.
    const told = JSON.stringify([first, one.json])
    assert.doesNotMatch(told, /adobo|sinigang|kare|dinner|2027-01-04|allerg|diet/)
  },
)
test(
  'a plan is given, lengthened and ended by the owner, and a bought one is left alone',
  options,
  async (t) => {
    const { url, supabase } = await world(t, psql)
    owner(supabase, psql, BOSS)
    const ana = supabase.make(ANA, 'her own password')
    const boss = await desk(url).enter(supabase, BOSS)
    const plan = `people/${ana}/plan`
    const month = new Date(Date.now() + 30 * DAY).toISOString()
    const given = (await boss.ask(plan, 'PUT', { until: month })).json as OwnerPerson
    assert.deepEqual(
      [given.plan, given.source, Date.parse(given.until ?? '')],
      ['premium', 'gift', Date.parse(month)],
    )
    const longer = (await boss.ask(plan, 'PUT', { until: null })).json as OwnerPerson
    assert.deepEqual([longer.plan, longer.source, longer.until], ['premium', 'gift', null])
    for (const until of [new Date(Date.now() - DAY).toISOString(), '2027-13-01T00:00:00Z', 'tomorrow', 7])
      assert.ok([400, 422].includes((await boss.ask(plan, 'PUT', { until })).status), String(until))
    assert.equal((await boss.ask(plan, 'PUT', { until: null, source: 'apple' })).status, 400)
    assert.equal(count(`select count(*) from private.plans where source = 'gift' and until is null`), 1)
    // The app tells her so, and nobody else.
    const hers = visitor(url)
    const opened = (await hers.signIn(supabase, ANA)) as {
      plans?: { known: { plan: { kind: string } } | null }
    }
    assert.equal(opened.plans?.known?.plan.kind, 'premium')
    const ended = (await boss.ask(plan, 'DELETE')).json as OwnerPerson
    assert.deepEqual([ended.plan, ended.source, ended.until], ['free', null, null])
    assert.equal(((await boss.ask(plan, 'DELETE')).json as OwnerPerson).plan, 'free')
    // What a store sold is the store's: shown, and never changed from here.
    psql(
      `insert into private.plans (user_id, source, until) values ('${ana}', 'apple', now() + interval '1 year')`,
    )
    const bought = (await boss.ask(`people/${ana}`)).json as OwnerPerson
    assert.deepEqual([bought.plan, bought.source], ['premium', 'apple'])
    assert.equal(code(await boss.ask(plan, 'PUT', { until: null })), '409 bought')
    assert.equal(code(await boss.ask(plan, 'DELETE')), '409 bought')
    assert.equal(code(await boss.ask(`people/${ana}/delete`, 'POST', { email: ANA })), '409 bought')
    assert.equal(count(`select count(*) from private.plans where source = 'apple'`), 1)
    const { lines } = (await boss.ask('log')).json as Log
    assert.deepEqual(
      lines.map((line) => [line.what, line.owner, line.person]),
      [
        ['plan_ended', BOSS, ANA],
        ['plan_given', BOSS, ANA],
        ['plan_given', BOSS, ANA],
      ],
    )
  },
)
test(
  'a person is deleted only after their address was typed, and the log forgets who it was',
  options,
  async (t) => {
    const { url, supabase } = await world(t, psql)
    const me = owner(supabase, psql, BOSS)
    const ana = supabase.make(ANA, 'her own password')
    psql(
      `set session_replication_role = replica; insert into public.hearts (user_id, recipe_id, version, dish) values ('${ana}', 'adobo', 'v1', 'adobo')`,
    )
    const boss = await desk(url).enter(supabase, BOSS)
    await boss.ask(`people/${ana}/plan`, 'PUT', { until: null })
    const gone = `people/${ana}/delete`
    assert.equal(code(await boss.ask(gone, 'POST', { email: 'anna@example.test' })), '422 wrong_address')
    assert.equal(code(await boss.ask(gone, 'POST', { email: BOSS })), '422 wrong_address')
    assert.equal((await boss.ask(gone, 'POST', {})).status, 400)
    assert.equal(code(await boss.ask(`people/${ana}`, 'DELETE')), '404 unavailable')
    assert.equal(count(`select count(*) from auth.users where id = '${ana}'`), 1)
    // An owner is taken off the table first, by hand.
    assert.equal(code(await boss.ask(`people/${me}/delete`, 'POST', { email: BOSS })), '409 is_owner')
    assert.deepEqual((await boss.ask(gone, 'POST', { email: ANA })).json, { deleted: true })
    assert.equal(count(`select count(*) from auth.users where id = '${ana}'`), 0)
    assert.equal(
      count('select (select count(*) from public.hearts) + (select count(*) from private.plans)'),
      0,
    )
    assert.equal(code(await boss.ask(`people/${ana}`)), '404 unavailable')
    assert.equal(code(await boss.ask(gone, 'POST', { email: ANA })), '404 unavailable')
    const log = await boss.ask('log')
    const { lines } = log.json as Log
    assert.deepEqual(
      lines.map((line) => [line.what, line.person, line.subject, line.before, line.after]),
      [
        ['person_deleted', null, null, null, null],
        ['plan_given', null, null, null, { source: 'gift', until: null }],
      ],
    )
    assert.doesNotMatch(log.text, /ana@|adobo/)
    assert.doesNotMatch(log.text, new RegExp(ana))
  },
)
test('settings are written a section at a time, with the revision they were read at', options, async (t) => {
  const { url, supabase } = await world(t, psql)
  owner(supabase, psql, BOSS)
  const boss = await desk(url).enter(supabase, BOSS)
  const read = async () => (await boss.ask('settings')).json as OwnerSettings
  const fresh = await read()
  assert.deepEqual(fresh.defaults, DEFAULTS)
  for (const [name, kept] of Object.entries(fresh.sections))
    assert.deepEqual(
      kept,
      { value: DEFAULTS[name as keyof typeof DEFAULTS], revision: 0, updatedAt: null },
      name,
    )
  assert.ok(fresh.fixed.includes('Allergy notices') && fresh.fixed.includes('Keys and passwords'))
  const parts = { ...DEFAULTS.parts, chat: false }
  assert.deepEqual((await boss.ask('settings/parts', 'PUT', { value: parts, revision: 0 })).json, {
    revision: 1,
  })
  // The app shows it at once.
  const opened = (await visitor(url).open()) as { settings?: { parts: { chat: boolean } } }
  assert.equal(opened.settings?.parts.chat, false)
  // Another console that read before the change is told to look again, and changes nothing.
  const late = await boss.ask('settings/parts', 'PUT', { value: DEFAULTS.parts, revision: 0 })
  assert.equal(code(late), '409 revision_conflict')
  assert.deepEqual((await read()).sections.parts.value, parts)
  assert.deepEqual((await boss.ask('settings/parts', 'PUT', { value: DEFAULTS.parts, revision: 1 })).json, {
    revision: 2,
  })
  // Written again as it is: nothing changes and nothing is logged.
  assert.deepEqual((await boss.ask('settings/parts', 'PUT', { value: DEFAULTS.parts, revision: 2 })).json, {
    revision: 2,
  })
  const bad: [string, unknown][] = [
    ['parts', { ...DEFAULTS.parts, allergyNotice: false }],
    ['parts', { chat: false }],
    ['limits', { hearts: 0, days: 3 }],
    ['limits', { hearts: 20, days: 3, premium: 1 }],
    ['notice', { en: '<b>hello</b>', fil: '', it: '', until: null }],
    ['notice', { en: 'hello', fil: '', it: '', until: 'soon' }],
    ['look', { palette: 'neon', theme: 'system' }],
    ['plans', { required: false, freeDays: 0 }],
    ['plans', { required: false, freeDays: 7, price: '4.99' }],
    ['dishes', { hidden: ['adobo', 'adobo'], premium: [], picks: [] }],
  ]
  for (const [section, value] of bad)
    assert.equal(
      (await boss.ask(`settings/${section}`, 'PUT', { value, revision: 0 })).status,
      400,
      JSON.stringify(value),
    )
  for (const section of ['keys', 'legal', 'allergens', 'owners', '__proto__'])
    assert.equal(
      code(await boss.ask(`settings/${section}`, 'PUT', { value: {}, revision: 0 })),
      '404 unavailable',
    )
  const dishes = { hidden: ['adobo'], premium: ['no_such_dish'], picks: [] }
  assert.equal(
    code(await boss.ask('settings/dishes', 'PUT', { value: dishes, revision: 0 })),
    '422 unknown_dish',
  )
  const many = ((await boss.ask('dishes')).json as Dishes).dishes
  assert.ok(many.length > 400 && many.some((dish) => dish.id === 'adobo' && dish.cooked))
  const lots = { hidden: many.slice(0, 500).map((dish) => dish.id), premium: [], picks: ['adobo'] }
  assert.deepEqual((await boss.ask('settings/dishes', 'PUT', { value: lots, revision: 0 })).json, {
    revision: 1,
  })
  // Nothing to buy yet: nobody can be asked for a plan.
  const required = { required: true, freeDays: 7 }
  assert.equal(
    code(await boss.ask('settings/plans', 'PUT', { value: required, revision: 0 })),
    '409 no_purchase_yet',
  )
  assert.deepEqual(
    (await boss.ask('settings/plans', 'PUT', { value: { required: false, freeDays: 14 }, revision: 0 })).json,
    { revision: 1 },
  )
  assert.equal(
    code(await boss.ask('settings/plans', 'PUT', { value: { required: true, freeDays: 14 }, revision: 1 })),
    '409 no_purchase_yet',
  )
  assert.equal((await read()).sections.plans.value.required, false)
  // A plan with a store's name on it is not enough: a tester's trial purchase has one too.
  const ana = supabase.make(ANA, 'her own password')
  psql(
    `insert into private.plans (user_id, source, until) values ('${ana}', 'google', now() + interval '1 month')`,
  )
  assert.equal(
    code(await boss.ask('settings/plans', 'PUT', { value: { required: true, freeDays: 14 }, revision: 1 })),
    '409 no_purchase_yet',
  )
  // Once a purchase from a live store was kept (here: marked by hand), the switch can be set.
  psql('update private.shop_door set proven_at = now()')
  t.after(() => psql('update private.shop_door set proven_at = null'))
  assert.deepEqual(
    (await boss.ask('settings/plans', 'PUT', { value: { required: true, freeDays: 14 }, revision: 1 })).json,
    { revision: 2 },
  )
  const log = (await boss.ask('log')).json as Log
  assert.deepEqual(
    log.lines.map((line) => [line.what, line.subject]),
    [
      ['settings_written', 'plans'],
      ['settings_written', 'plans'],
      ['settings_written', 'dishes'],
      ['settings_written', 'parts'],
      ['settings_written', 'parts'],
    ],
  )
  assert.deepEqual(
    [log.lines.at(-1)?.before, log.lines.at(-1)?.after, log.lines.at(-1)?.owner],
    [null, parts, BOSS],
  )
  assert.equal(log.next, null)
  assert.equal(code(await boss.ask('log?before=0')), '400 invalid_request')
  assert.deepEqual(((await boss.ask(`log?before=${log.lines.at(-1)?.id}`)).json as Log).lines, [])
})
