import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { authorize, RecoveryClock, restoreTime } from '../../apps/mobile/offline/clock.ts'
import { type Draft, enqueue, prepare } from '../../apps/mobile/offline/queue.ts'
import { now, setup, snapshot } from '../storage/fixture.ts'

test('grants cannot survive clock rollback, extend for more than a day, or grow on reboot', () => {
  const grant = authorize({ account: 'a', serverNow: now, until: now + 7 * 86_400_000 }, 1500)
  assert.ok(grant)
  assert.equal(grant.until, now + 86_400_000)
  assert.equal(restoreTime(grant, 2500), now + 1000)
  assert.equal(restoreTime(grant, 1499), null)
  assert.equal(restoreTime(grant, 1500 + 86_400_000), null)
  assert.equal(authorize({ account: 'a', serverNow: now, until: NaN }, 1500), null)
  assert.equal(authorize({ account: '', serverNow: now, until: now + 1000 }, 1500), null)
})

test('wall clock changes cannot rewind active timers, missed suspend time is flagged', () => {
  let wall = 1500,
    mono = 50
  const clock = new RecoveryClock(
    now,
    () => wall,
    () => mono,
  )
  mono += 2000
  wall += 2000
  assert.equal(clock.time(), now + 2000)
  assert.equal(clock.uncertain, false)
  mono += 1000
  wall -= 80_000
  assert.equal(clock.time(), now + 3000)
  assert.equal(clock.uncertain, true)
  wall = 1500 + 300_000
  assert.equal(clock.time(), now + 300_000)
})

test('queued start, pause and resume replay only the active intervals and freeze the payload before dispatch', (t) => {
  const { store } = setup(t)
  const timerId = randomUUID()
  const view = store.start('a', randomUUID(), snapshot())
  const draft: Draft = { view, queue: [] }
  enqueue(
    draft,
    { kind: 'timer_start', timerId, stepId: 'prepare', durationMs: 60_000, label: 'Rest', elapsedMs: 0 },
    now,
  )
  enqueue(draft, { kind: 'timer_pause', timerId }, now + 4000)
  enqueue(draft, { kind: 'timer_resume', timerId }, now + 13000)
  const first = prepare(draft, now + 15000)
  assert.ok(first)
  assert.deepEqual(first.action, {
    kind: 'timer_start',
    timerId,
    stepId: 'prepare',
    durationMs: 60000,
    label: 'Rest',
    elapsedMs: 4000,
  })
  assert.deepEqual(prepare(draft, now + 30000), first)
  draft.queue.shift()
  assert.deepEqual(prepare(draft, now + 31000)?.action, { kind: 'timer_pause', timerId, remainingMs: 56000 })
  draft.queue.shift()
  assert.deepEqual(prepare(draft, now + 31000)?.action, {
    kind: 'timer_resume',
    timerId,
    elapsedMs: 18000,
    observedAt: now + 31_000,
  })
})

test('late first dispatch caps elapsed time and a reset starts its own generation', (t) => {
  const { store } = setup(t)
  const timerId = randomUUID()
  const draft: Draft = { view: store.start('a', randomUUID(), snapshot()), queue: [] }
  enqueue(
    draft,
    { kind: 'timer_start', timerId, stepId: 'prepare', durationMs: 10_000, label: 'Rest', elapsedMs: 2_000 },
    now,
  )
  enqueue(draft, { kind: 'timer_reset', timerId }, now + 13000)
  const start = prepare(draft, now + 15000)?.action
  assert.ok(start && 'kind' in start && start.kind === 'timer_start')
  assert.equal(start.elapsedMs, 10_000)
  draft.queue.shift()
  assert.deepEqual(prepare(draft, now + 15000)?.action, {
    kind: 'timer_reset',
    timerId,
    elapsedMs: 2000,
    observedAt: now + 15_000,
  })
})
