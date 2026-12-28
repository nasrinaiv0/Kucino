import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { StoreError } from '../../apps/api/store.ts'
import { scaleRecipe } from '../../packages/calculation/scale.ts'
import type { Finish, Progress, Recipe } from '../../packages/contracts/cooking.ts'
import { balances, consume, finish, now, ready, seed, setup, snapshot, verified } from './fixture.ts'

function denied(action: () => unknown, status: number, code: string) {
  assert.throws(
    action,
    (err: unknown) => err instanceof StoreError && err.status === status && err.code === code,
  )
}

test('a trusted start pins an immutable scaled version, including across a second connection', (t) => {
  const { store, open, db, clock } = setup(t)
  const original = snapshot()
  const key = randomUUID()
  const first = store.start('a', key, original)
  assert.equal(first.revision, 1)
  assert.equal(first.currentStep, 'prepare')
  assert.equal(first.state, 'in_progress')
  assert.equal(first.snapshot.lines[0]?.scaled?.min, '2/3')
  assert.match(first.hash, /^[a-f0-9]{64}$/)
  first.snapshot.lines.length = 0
  original.recipe.steps.length = 0
  const other = open()
  try {
    const restored = other.get('a', first.id)
    assert.deepEqual(restored.snapshot, snapshot())
    assert.equal(restored.hash, first.hash)
    assert.deepEqual(other.start('a', key, snapshot()), restored)
    clock.time++
    const second = other.start('a', randomUUID(), snapshot('v2'))
    assert.notEqual(second.hash, first.hash)
    assert.deepEqual(
      store.active('a').map((s) => s.snapshot.recipe.version),
      ['v2', 'v1'],
    )
    assert.deepEqual(store.history('a'), [])
    denied(() => other.start('a', key, snapshot('v2')), 409, 'idempotency_conflict')
    assert.throws(
      () => db.exec('UPDATE cooking_sessions SET snapshot=snapshot,revision=revision+1'),
      /immutable/,
    )
  } finally {
    other.close()
  }
})

test('reject invalid scale, tampered lines and ambiguous step identity before a session exists', (t) => {
  const { store } = setup(t)
  const bad = snapshot()
  bad.lines.length = 0
  denied(() => store.start('a', randomUUID(), bad), 422, 'invalid_snapshot')
  const duplicate = snapshot()
  duplicate.recipe.steps.push({ ...(duplicate.recipe.steps[0] as Recipe['steps'][number]) })
  denied(() => store.start('a', randomUUID(), duplicate), 422, 'invalid_snapshot')
  denied(() => store.start('a', randomUUID(), { ...snapshot(), portions: '0' }), 422, 'invalid_snapshot')
  assert.deepEqual(store.active('a'), [])
})

test('bookmark updates pin versions and stay private and independent from sessions', (t) => {
  const { store, revoked } = setup(t)
  store.bookmark('a', 'dish', 'v1')
  store.bookmark('a', 'dish', 'v1')
  store.bookmark('b', 'dish', 'v1')
  store.bookmark('a', 'dish', 'v2')
  assert.deepEqual(store.bookmarks('a'), [{ recipeId: 'dish', version: 'v2' }])
  assert.deepEqual(store.bookmarks('b'), [{ recipeId: 'dish', version: 'v1' }])
  revoked.add('a:dish:v2')
  assert.deepEqual(store.bookmarks('a'), [])
  denied(() => store.bookmark('a', 'dish', 'v2'), 404, 'unavailable')
  store.bookmark('a', 'dish', null)
  revoked.clear()
  assert.deepEqual(store.bookmarks('a'), [])
  assert.equal(store.bookmarks('b').length, 1)
  assert.deepEqual(store.active('a'), [])
  assert.deepEqual(store.history('a'), [])
})

test('one owner cannot guess, edit, complete, replay or discover another owner’s cooking session', (t) => {
  const { store, revoked } = setup(t)
  const key = randomUUID()
  const first = store.start('a', key, snapshot())
  const sameKey = store.start('b', key, snapshot())
  assert.notEqual(first.id, sameKey.id)
  for (const actor of ['b', "' OR 1=1 --"]) {
    denied(() => store.get(actor, first.id), 404, 'unavailable')
    denied(() => store.event(actor, first.id, randomUUID(), 1, verified), 404, 'unavailable')
    denied(() => store.complete(actor, first.id, randomUUID(), 1, finish), 404, 'unavailable')
  }
  const eventId = randomUUID()
  store.event('a', first.id, eventId, 1, verified)
  revoked.add('a:dish:v1')
  denied(() => store.start('a', key, snapshot()), 404, 'unavailable')
  denied(() => store.get('a', first.id), 404, 'unavailable')
  denied(() => store.event('a', first.id, eventId, 1, verified), 404, 'unavailable')
  denied(() => store.complete('a', first.id, randomUUID(), 2, finish), 404, 'unavailable')
  assert.deepEqual(store.active('a'), [])
  assert.deepEqual(store.active('b'), [sameKey])
})

test('stale progress conflicts report the current revision and retries cannot undo newer actions', (t) => {
  const { store, open, db } = setup(t)
  const { id } = store.start('a', randomUUID(), snapshot())
  const key = randomUUID()
  const second = open()
  try {
    const checked = store.event('a', id, key, 1, verified)
    assert.deepEqual(checked.completedSteps, ['verify'])
    assert.throws(() => second.event('a', id, randomUUID(), 1, { kind: 'pause' }), {
      status: 409,
      code: 'revision_conflict',
      revision: 2,
    })
    second.event('a', id, randomUUID(), 2, { kind: 'playback', positionMs: 905 })
    const moved = second.event('a', id, randomUUID(), 3, { kind: 'step', stepId: 'verify' })
    assert.equal(moved.playbackMs, 0)
    assert.equal(moved.currentStep, 'verify')
    assert.deepEqual(store.event('a', id, key, 1, { done: true, stepId: 'verify', kind: 'check' }), moved)
    denied(() => store.event('a', id, key, 1, { ...verified, done: false }), 409, 'idempotency_conflict')
    const unchecked = store.event('a', id, randomUUID(), 4, { ...verified, done: false })
    assert.deepEqual(unchecked.completedSteps, [])
    assert.equal(db.prepare('SELECT count(*) AS n FROM cooking_events').get()?.n, 5)
  } finally {
    second.close()
  }
})

test('invalid edits leave the cursor and revision intact, abandon is terminal and creates no history', (t) => {
  const { store } = setup(t)
  const session = store.start('a', randomUUID(), snapshot())
  const events: Progress[] = [
    { kind: 'step', stepId: 'unknown' },
    { kind: 'check', stepId: 'unknown', done: true },
    { kind: 'playback', positionMs: -1 },
    { kind: 'playback', positionMs: 0.01 },
    { kind: 'playback', positionMs: Number.NaN },
    { kind: 'resume' },
  ]
  for (const event of events)
    denied(() => store.event('a', session.id, randomUUID(), 1, event), 422, 'invalid_event')
  assert.deepEqual(store.get('a', session.id), session)
  const paused = store.event('a', session.id, randomUUID(), 1, { kind: 'pause' })
  assert.equal(paused.state, 'paused')
  assert.deepEqual(store.active('a'), [paused])
  const resumed = store.event('a', session.id, randomUUID(), 2, { kind: 'resume' })
  assert.equal(resumed.state, 'in_progress')
  const canceled = store.event('a', session.id, randomUUID(), 3, { kind: 'abandon' })
  assert.equal(canceled.state, 'abandoned')
  denied(() => store.event('a', session.id, randomUUID(), 4, verified), 409, 'terminal_conflict')
  denied(() => store.complete('a', session.id, randomUUID(), 4, finish), 409, 'terminal_conflict')
  assert.deepEqual(store.active('a'), [])
  assert.deepEqual(store.history('a'), [])
})

test('only an explicit finish with critical steps confirmed may create history', (t) => {
  const { store, db } = setup(t)
  const { id } = store.start('a', randomUUID(), snapshot())
  denied(() => store.complete('a', id, randomUUID(), 1, finish), 422, 'critical_steps')
  store.event('a', id, randomUUID(), 1, verified)
  const invalid = [
    { confirmCooked: false },
    { consumePantry: 'yes' },
    { actualPortions: '0' },
    { actualPortions: '24.5' },
    { notes: 'x'.repeat(501) },
  ]
  for (const bad of invalid)
    denied(
      () => store.complete('a', id, randomUUID(), 2, { ...finish, ...bad } as Finish),
      422,
      'invalid_finish',
    )
  denied(() => store.complete('a', id, randomUUID(), 1, finish), 409, 'revision_conflict')
  assert.deepEqual(store.history('a'), [])
  assert.equal(db.prepare('SELECT count(*) AS n FROM inventory_movements').get()?.n, 0)
  store.event('a', id, randomUUID(), 2, { kind: 'pause' })
  const finished = store.complete('a', id, randomUUID(), 3, { ...finish, actualPortions: '3' })
  assert.equal(finished.state, 'completed')
  assert.equal(finished.revision, 4)
  assert.equal(store.history('a')[0]?.actualPortions, '3')
  assert.throws(() => db.exec("UPDATE cooking_sessions SET state='paused',revision=5"), /invalid transition/)
})

test('same finish intent replays once, different intent conflicts, new session logs separately', (t) => {
  const { store, db, clock, revoked } = setup(t)
  const { id } = store.start('a', randomUUID(), snapshot())
  store.event('a', id, randomUUID(), 1, verified)
  store.bookmark('a', 'dish', 'v1')
  const key = randomUUID()
  const detail = { ...finish, notes: 'private kitchen note' }
  const completed = store.complete('a', id, key, 2, detail)
  assert.deepEqual(store.complete('a', id, key, 2, detail), completed)
  assert.deepEqual(store.complete('a', id, randomUUID(), 2, detail), completed)
  denied(() => store.complete('a', id, key, 2, finish), 409, 'idempotency_conflict')
  denied(() => store.complete('a', id, randomUUID(), 3, finish), 409, 'terminal_conflict')
  denied(() => store.event('a', id, randomUUID(), 3, { kind: 'resume' }), 409, 'terminal_conflict')
  store.bookmark('a', 'dish', null)
  const history = store.history('a')
  assert.equal(history.length, 1)
  assert.deepEqual(history[0], {
    id: history[0]?.id,
    sessionId: id,
    recipeId: 'dish',
    version: 'v1',
    actualPortions: '2',
    completedAt: now,
  })
  assert.deepEqual(store.history('b'), [])
  assert.deepEqual(store.active('a'), [])
  assert.equal(db.prepare('SELECT notes FROM cooking_history').get()?.notes, detail.notes)
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM outbox_events WHERE event_type='cooking.session.completed'").get()
      ?.n,
    1,
  )
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM outbox_events WHERE event_type='cooking.history.logged'").get()?.n,
    1,
  )
  assert.equal(db.prepare('SELECT count(*) AS n FROM inventory_movements').get()?.n, 0)
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM outbox_events').all()).includes(detail.notes))
  clock.time++
  const again = store.start('a', randomUUID(), snapshot('v2'))
  store.event('a', again.id, randomUUID(), 1, verified)
  store.complete('a', again.id, randomUUID(), 2, finish)
  assert.deepEqual(
    store.history('a').map((h) => h.version),
    ['v2', 'v1'],
  )
  revoked.add('a:dish:v1')
  assert.deepEqual(
    store.history('a').map((h) => h.version),
    ['v2'],
  )
  denied(() => store.complete('a', id, key, 2, detail), 404, 'unavailable')
})

const timerId = randomUUID()
const lateId = randomUUID()
const timer: Extract<Progress, { kind: 'timer_start' }> = {
  kind: 'timer_start',
  timerId,
  stepId: 'prepare',
  label: 'Rice',
  durationMs: 10_000,
  elapsedMs: 1_000,
}

test('independent timers survive playback, pause, another connection, foreground expiry and replay', (t) => {
  const { store, open, clock } = setup(t)
  const { id } = store.start('a', randomUUID(), snapshot())
  const key = randomUUID()
  const started = store.event('a', id, key, 1, timer)
  assert.deepEqual(started.timers, [
    {
      id: timerId,
      label: 'Rice',
      state: 'running',
      stepId: 'prepare',
      durationMs: 10_000,
      remainingMs: 9_000,
      deadline: now + 9_000,
      generation: 1,
    },
  ])
  store.event('a', id, randomUUID(), 2, {
    ...timer,
    timerId: randomUUID(),
    label: 'Rest',
    stepId: 'verify',
    durationMs: 30_000,
  })
  clock.time += 2_000
  store.event('a', id, randomUUID(), 3, { kind: 'playback', positionMs: 1200 })
  store.event('a', id, randomUUID(), 4, { kind: 'pause' })
  const other = open()
  try {
    assert.deepEqual(
      other.active('a')[0]?.timers.map((t) => t.remainingMs),
      [7_000, 27_000],
    )
    assert.equal(other.get('a', id).playbackMs, 1200)
    clock.time += 8_000
    const replayed = other.event('a', id, key, 1, timer)
    assert.equal(replayed.revision, 5)
    assert.equal(replayed.state, 'paused')
    assert.deepEqual(
      replayed.timers.map((t) => [t.state, t.remainingMs, t.deadline]),
      [
        ['elapsed', 0, null],
        ['running', 19_000, now + 29_000],
      ],
    )
    assert.deepEqual(replayed.completedSteps, [])
    assert.deepEqual(other.history('a'), [])
    denied(() => other.complete('a', id, randomUUID(), 5, finish), 422, 'critical_steps')
    other.event('a', id, randomUUID(), 5, verified)
    const ended = other.complete('a', id, randomUUID(), 6, finish)
    assert.deepEqual(
      ended.timers.map((t) => t.state),
      ['elapsed', 'canceled'],
    )
    assert.deepEqual(store.get('a', id), ended)
  } finally {
    other.close()
  }
})

test('timer pause freezes remaining time, resume honors offline delay and reset creates a new generation', (t) => {
  const { store, clock } = setup(t)
  const { id } = store.start('a', randomUUID(), snapshot())
  store.event('a', id, randomUUID(), 1, timer)
  clock.time += 2_000
  const paused = store.event('a', id, randomUUID(), 2, { kind: 'timer_pause', timerId })
  assert.equal(paused.timers[0]?.remainingMs, 7_000)
  assert.equal(paused.timers[0]?.deadline, null)
  clock.time += 50_000
  assert.deepEqual(store.get('a', id), paused)
  const resumed = store.event('a', id, randomUUID(), 3, {
    kind: 'timer_resume',
    timerId,
    elapsedMs: 800,
  })
  assert.equal(resumed.timers[0]?.deadline, clock.time + 6_200)
  clock.time += 10_000
  assert.equal(store.get('a', id).timers[0]?.state, 'elapsed')
  const offlinePause = store.event('a', id, randomUUID(), 4, {
    kind: 'timer_pause',
    timerId,
    remainingMs: 4_300,
  })
  assert.equal(offlinePause.timers[0]?.remainingMs, 4_300)
  assert.equal(offlinePause.timers[0]?.state, 'paused')
  const canceled = store.event('a', id, randomUUID(), 5, { kind: 'timer_cancel', timerId })
  assert.equal(canceled.timers[0]?.state, 'canceled')
  const reset = store.event('a', id, randomUUID(), 6, {
    kind: 'timer_reset',
    timerId,
    elapsedMs: 200,
  })
  assert.equal(reset.timers[0]?.generation, 2)
  assert.equal(reset.timers[0]?.deadline, clock.time + 9_800)
  clock.time += 1_000
  assert.equal(store.get('a', id).timers[0]?.remainingMs, 8_800)
  clock.time -= 60_000
  assert.equal(store.get('a', id).timers[0]?.remainingMs, 8_800)
  const abandoned = store.event('a', id, randomUUID(), 7, { kind: 'abandon' })
  assert.equal(abandoned.timers[0]?.state, 'canceled')
})

test('reject impossible timer durations, adjustments, duplicates, invalid transitions and labels', (t) => {
  const { store } = setup(t)
  const { id } = store.start('a', randomUUID(), snapshot())
  const invalid: Progress[] = [
    { ...timer, durationMs: 999 },
    { ...timer, durationMs: 86_400_001 },
    { ...timer, durationMs: 1000.5 },
    { ...timer, elapsedMs: -1 },
    { ...timer, elapsedMs: 10_001 },
    { ...timer, label: '  ' },
    { ...timer, label: 'x'.repeat(81) },
    { ...timer, label: '\nunsafe' },
    { ...timer, timerId: '' },
    { ...timer, timerId: 'not-a-uuid' },
    { ...timer, stepId: 'wrong' },
    { kind: 'timer_cancel', timerId: 'unknown' },
  ]
  for (const event of invalid)
    denied(() => store.event('a', id, randomUUID(), 1, event), 422, 'invalid_event')
  const started = store.event('a', id, randomUUID(), 1, timer)
  const edits: Progress[] = [
    timer,
    { kind: 'timer_resume', timerId },
    { kind: 'timer_pause', timerId, remainingMs: 9_001 },
    { kind: 'timer_reset', timerId, elapsedMs: 10_001 },
    { kind: 'timer_reset', timerId, remainingMs: 5 },
    { kind: 'timer_pause', timerId, elapsedMs: 5 },
  ]
  for (const event of edits) denied(() => store.event('a', id, randomUUID(), 2, event), 422, 'invalid_event')
  assert.deepEqual(store.get('a', id), started)
  const expired = store.event('a', id, randomUUID(), 2, { ...timer, timerId: lateId, elapsedMs: 10_000 })
  assert.equal(expired.timers[1]?.state, 'elapsed')
  denied(
    () => store.event('a', id, randomUUID(), 3, { kind: 'timer_pause', timerId: lateId }),
    422,
    'invalid_event',
  )
})

test('confirmed pantry movements use exact fractions, affect only matching units and replay once', (t) => {
  const { store, db } = setup(t)
  seed(db)
  db.exec("INSERT INTO pantry_items VALUES('a','rice','g',840,1)")
  const id = ready(store)
  const key = randomUUID()
  const completed = store.complete('a', id, key, 2, consume)
  assert.equal(completed.state, 'completed')
  assert.deepEqual(store.complete('a', id, key, 2, consume), completed)
  assert.deepEqual(store.complete('a', id, randomUUID(), 2, consume), completed)
  const stock = db.prepare('SELECT ingredient_id,unit,quantity FROM pantry_items WHERE owner=? ORDER BY unit')
  assert.deepEqual(
    stock.all('a').map((r) => [r.ingredient_id, r.unit, r.quantity]),
    [
      ['garlic', 'clove', 0],
      ['rice', 'cup', 0],
      ['rice', 'g', 840],
    ],
  )
  assert.deepEqual(
    stock.all('b').map((r) => r.quantity),
    [5, 12],
  )
  const movements = db
    .prepare('SELECT line_id,delta,per_unit FROM inventory_movements ORDER BY line_id')
    .all()
  assert.deepEqual(
    movements.map((m) => [m.line_id, m.delta, m.per_unit]),
    [
      ['garlic', -2, 1],
      ['rice', -2, 3],
    ],
  )
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM outbox_events WHERE event_type='pantry.movement.recorded'").get()
      ?.n,
    2,
  )
  assert.throws(() => db.exec('UPDATE inventory_movements SET delta=-5'), /immutable/)
  assert.throws(() => db.exec('DELETE FROM inventory_movements'), /immutable/)
})

test('a shortage on a later line leaves all balances, history, outbox, receipts and session unchanged', (t) => {
  const { store, db } = setup(t)
  seed(db)
  db.exec("UPDATE pantry_items SET quantity=1 WHERE owner='a' AND ingredient_id='garlic'")
  const id = ready(store)
  const key = randomUUID()
  const before = store.get('a', id)
  denied(() => store.complete('a', id, key, 2, consume), 409, 'pantry_conflict')
  assert.deepEqual(store.get('a', id), before)
  assert.deepEqual(balances(db), [1, 2, 5, 12])
  assert.equal(store.history('a').length, 0)
  assert.equal(db.prepare('SELECT count(*) AS n FROM inventory_movements').get()?.n, 0)
  assert.equal(db.prepare('SELECT count(*) AS n FROM outbox_events').get()?.n, 1)
  assert.equal(db.prepare('SELECT count(*) AS n FROM cooking_events').get()?.n, 2)
  assert.equal(store.complete('a', id, randomUUID(), 2, finish).state, 'completed')
  assert.deepEqual(balances(db), [1, 2, 5, 12])
})

test('pantry consumption refuses missing stock, unrepresentable fractions and uncertain or changed amounts', (t) => {
  const { store, db } = setup(t)
  const id = ready(store)
  denied(() => store.complete('a', id, randomUUID(), 2, consume), 409, 'pantry_conflict')
  seed(db)
  denied(
    () => store.complete('a', id, randomUUID(), 2, { ...consume, actualPortions: '3' }),
    409,
    'pantry_conflict',
  )
  db.exec("UPDATE pantry_items SET per_unit=10,quantity=100 WHERE owner='a' AND ingredient_id='rice'")
  denied(() => store.complete('a', id, randomUUID(), 2, consume), 409, 'pantry_conflict')
  db.exec("UPDATE pantry_items SET per_unit=3,quantity=2 WHERE owner='a' AND ingredient_id='rice'")
  for (const variant of [
    { amount: null },
    { optional: true },
    { amount: { min: '1', max: '2', unit: 'cup' } },
    { amount: { min: '1', unit: '' } },
  ]) {
    const { recipe } = snapshot()
    Object.assign(recipe.ingredients[0] as Recipe['ingredients'][number], variant)
    const ambiguous = ready(store, scaleRecipe(recipe, '2', 'en'))
    denied(() => store.complete('a', ambiguous, randomUUID(), 2, consume), 409, 'pantry_conflict')
  }
  assert.deepEqual(balances(db), [2, 2, 5, 12])
  assert.deepEqual(store.history('a'), [])
})

test('outbox failure rolls back completion and debits, allowing recovery with the same command', (t) => {
  const { store, db } = setup(t)
  seed(db)
  const id = ready(store)
  const key = randomUUID()
  db.exec(`CREATE TRIGGER synthetic_outage BEFORE INSERT ON outbox_events
  WHEN NEW.event_type='pantry.movement.recorded' BEGIN SELECT RAISE(ABORT,'private failure'); END`)
  denied(() => store.complete('a', id, key, 2, consume), 500, 'storage_failure')
  assert.equal(store.get('a', id).revision, 2)
  assert.equal(store.history('a').length, 0)
  assert.deepEqual(balances(db), [2, 2, 5, 12])
  db.exec('DROP TRIGGER synthetic_outage')
  assert.equal(store.complete('a', id, key, 2, consume).state, 'completed')
  assert.deepEqual(balances(db), [0, 0, 5, 12])
})

test('a held writer lock yields a retryable conflict without a receipt', (t) => {
  const { store, db } = setup(t)
  const key = randomUUID()
  db.exec('BEGIN IMMEDIATE')
  try {
    denied(() => store.start('a', key, snapshot()), 503, 'storage_busy')
  } finally {
    db.exec('ROLLBACK')
  }
  assert.deepEqual(store.active('a'), [])
  assert.equal(store.start('a', key, snapshot()).revision, 1)
})

test('empty or ill-formed owners and invalid command identifiers cannot create shared private data', (t) => {
  const { store, db } = setup(t)
  for (const owner of ['', '   ', 'x\0y', '\ud800']) {
    denied(() => store.start(owner, randomUUID(), snapshot()), 401, 'unauthorized')
    denied(() => store.bookmark(owner, 'dish', 'v1'), 401, 'unauthorized')
    denied(() => store.history(owner), 401, 'unauthorized')
    denied(() => store.active(owner), 401, 'unauthorized')
    denied(() => store.bookmarks(owner), 401, 'unauthorized')
    denied(() => store.get(owner, randomUUID()), 401, 'unauthorized')
  }
  for (const key of ['', 'not-an-id', 'x'.repeat(4096)]) {
    denied(() => store.start('a', key, snapshot()), 400, 'invalid_key')
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM cooking_events').get()?.n, 0)
  const key = randomUUID()
  assert.deepEqual(store.start('a', key, snapshot()), store.start('a', key.toUpperCase(), snapshot()))
})

test('an offline pause with no remaining time reports elapsed and never marks a step', (t) => {
  const { store } = setup(t)
  const { id } = store.start('a', randomUUID(), snapshot())
  store.event('a', id, randomUUID(), 1, timer)
  const elapsed = store.event('a', id, randomUUID(), 2, { kind: 'timer_pause', timerId, remainingMs: 0 })
  assert.equal(elapsed.timers[0]?.state, 'elapsed')
  assert.equal(elapsed.timers[0]?.deadline, null)
  assert.deepEqual(elapsed.completedSteps, [])
})

test('ignored duplicate movements never cause a second debit', (t) => {
  const { store, db } = setup(t)
  seed(db)
  db.exec("UPDATE pantry_items SET quantity=quantity*2 WHERE owner='a'")
  const id = ready(store)
  store.complete('a', id, randomUUID(), 2, consume)
  db.exec('INSERT OR IGNORE INTO inventory_movements SELECT * FROM inventory_movements')
  assert.deepEqual(balances(db), [2, 2, 5, 12])
})

const HELD = ['bookmarks', 'cooking_sessions', 'cooking_history', 'cooking_events', 'outbox_events']

test('erasing leaves nothing of that person behind and touches nobody else', (t) => {
  const { store, db } = setup(t)
  const rows = (owner: string) =>
    HELD.map((table) => db.prepare(`SELECT count(*) AS n FROM ${table} WHERE owner=?`).get(owner)?.n)
  store.bookmark('a', 'dish', 'v1')
  store.bookmark('b', 'dish', 'v1')
  store.complete('a', ready(store), randomUUID(), 2, { ...finish, notes: 'Less salt' })
  ready(store)
  const other = store.start('b', randomUUID(), snapshot())
  const before = rows('b')
  assert.ok(rows('a').every((count) => Number(count) > 0))
  store.forget('a')
  assert.deepEqual(rows('a'), [0, 0, 0, 0, 0])
  assert.deepEqual(rows('b'), before)
  assert.equal(store.get('b', other.id).id, other.id)
  store.forget('a')
})

test('erasing keeps only the pantry ledger that may not be deleted, without the notes', (t) => {
  const { store, db } = setup(t)
  seed(db)
  store.complete('a', ready(store), randomUUID(), 2, { ...consume, notes: 'Less salt' })
  store.complete('a', ready(store), randomUUID(), 2, finish)
  store.forget('a')
  assert.deepEqual(
    db
      .prepare("SELECT notes,consume_pantry FROM cooking_history WHERE owner='a'")
      .all()
      .map((row) => ({ ...row })),
    [{ notes: null, consume_pantry: 1 }],
  )
  assert.equal(db.prepare("SELECT count(*) AS n FROM inventory_movements WHERE owner='a'").get()?.n, 2)
})

test('a cooking handed to another keeper comes back whole, with its receipts and its meal', (t) => {
  const { store, clock } = setup(t)
  const other = setup(t).store
  const [begin, check, end] = [randomUUID(), randomUUID(), randomUUID()]
  const id = randomUUID()
  assert.equal(store.start('a', begin, snapshot(), id).id, id)
  denied(() => store.start('a', randomUUID(), snapshot(), 'not-an-id'), 400, 'invalid_key')
  clock.time += 5
  const moved = store.event('a', id, check, 1, verified)
  const kept = store.keep('a', id)
  // The recipe does not travel: whoever takes the cooking back brings it from the collection.
  assert.doesNotMatch(JSON.stringify(kept), /Fixture|rice/)
  assert.deepEqual([kept.revision, kept.receipts.length, kept.meal], [2, 2, null])

  other.take('b', snapshot(), JSON.parse(JSON.stringify(kept)))
  assert.deepEqual(other.get('b', id), { ...moved, timers: other.get('b', id).timers })
  // The same requests once more are answered as before, and not done twice.
  assert.equal(other.start('b', begin, snapshot(), id).revision, 2)
  assert.equal(other.event('b', id, check, 1, verified).revision, 2)
  denied(() => other.event('b', id, randomUUID(), 1, verified), 409, 'revision_conflict')
  const done = other.complete('b', id, end, 2, finish)
  const ended = other.keep('b', id)
  assert.deepEqual([ended.state, ended.meal?.portions, ended.receipts.length], ['completed', '2', 3])

  const third = setup(t).store
  third.take('c', snapshot(), ended)
  assert.deepEqual(third.complete('c', id, end, 2, finish), done)
  assert.deepEqual(third.complete('c', id, randomUUID(), 2, finish), done)
  assert.equal(third.history('c').length, 1)
  // A keeper cannot bring a cooking whose recipe is not the collection's own.
  const forged = snapshot()
  forged.lines = []
  denied(() => setup(t).store.take('d', forged, kept), 422, 'invalid_snapshot')
})

test('only the newest receipts travel with a cooking, and the first always does', (t) => {
  const { store } = setup(t)
  const begin = randomUUID()
  const { id } = store.start('a', begin, snapshot())
  for (let revision = 1; revision <= 60; revision++)
    store.event('a', id, randomUUID(), revision, { kind: 'playback', positionMs: revision })
  const { receipts } = store.keep('a', id)
  assert.equal(receipts.length, 40)
  assert.ok(receipts.some((one) => one.operation === 'start' && one.key === begin))
  assert.equal(Math.max(...receipts.map((one) => one.revision)), 61)
  assert.ok(JSON.stringify(store.keep('a', id)).length < 8000)
})
