import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { type Draft, enqueue, prepare } from '../../apps/mobile/offline/queue.ts'
import type { Progress } from '../../packages/contracts/cooking.ts'
import { editTimer, project } from '../../packages/domain/timers.ts'
import { now, setup, snapshot } from '../storage/fixture.ts'

test('client timer projections and the authoritative API agree on deadlines, generations and errors', (t) => {
  const { store, clock } = setup(t)
  const local = store.start('a', randomUUID(), snapshot())
  const timerId = randomUUID()
  const sequence: Extract<Progress, { timerId: string }>[] = [
    { kind: 'timer_start', timerId, stepId: 'prepare', label: 'Rice', durationMs: 12_000, elapsedMs: 2_000 },
    { kind: 'timer_pause', timerId },
    { kind: 'timer_resume', timerId, elapsedMs: 500 },
    { kind: 'timer_cancel', timerId },
    { kind: 'timer_reset', timerId, elapsedMs: 1_000 },
  ]
  for (const event of sequence) {
    editTimer(local, event, clock.time)
    const server = store.event('a', local.id, randomUUID(), local.revision++, event)
    assert.deepEqual(project(structuredClone(local), clock.time).timers, server.timers)
    clock.time += 1_000
  }
  assert.equal(local.timers[0]?.deadline, now + 15_000)
  const invalid = { kind: 'timer_resume', timerId } as const
  assert.throws(() => editTimer(local, invalid, clock.time))
  assert.throws(() => store.event('a', local.id, randomUUID(), local.revision, invalid), {
    status: 422,
    code: 'invalid_event',
  })
  clock.time += 40_000
  assert.equal(project(local, clock.time).timers[0]?.state, 'elapsed')
  assert.equal(local.state, 'in_progress')
  assert.deepEqual(local.completedSteps, [])
})

test('delayed dispatch and lost acknowledgement cannot restart a running timer', (t) => {
  const { store, clock } = setup(t)
  const s = store.start('a', randomUUID(), snapshot())
  const draft: Draft = { view: structuredClone(s), queue: [] }
  const timerId = randomUUID()
  enqueue(
    draft,
    { kind: 'timer_start', timerId, stepId: 'prepare', label: 'Rice', durationMs: 10_000, elapsedMs: 0 },
    now,
  )
  const first = structuredClone(prepare(draft, now + 1000))
  // A request fails before reaching the server, then gets retried after expiry.
  clock.time += 60_000
  const retry = prepare(draft, clock.time)
  assert.deepEqual(retry, first)
  assert.ok(retry && 'kind' in retry.action)
  const received = store.event('a', s.id, retry.key, retry.revision, retry.action)
  assert.equal(received.timers[0]?.state, 'elapsed')
  assert.equal(received.state, 'in_progress')
  assert.deepEqual(received.completedSteps, [])
  // Also retry after server acceptance and loss of the acknowledgement.
  clock.time += 2000
  const again = store.event('a', s.id, retry.key, retry.revision, retry.action)
  assert.equal(again.revision, received.revision)
  assert.deepEqual(again.timers, received.timers)
})

test('a delayed start and a queued offline pause preserve the actual stopped time', (t) => {
  const { store, clock } = setup(t)
  const s = store.start('a', randomUUID(), snapshot())
  const draft: Draft = { view: structuredClone(s), queue: [] }
  const timerId = randomUUID()
  enqueue(
    draft,
    { kind: 'timer_start', timerId, stepId: 'prepare', label: 'Rice', durationMs: 10_000, elapsedMs: 0 },
    now,
  )
  prepare(draft, now + 1000)
  enqueue(draft, { kind: 'timer_pause', timerId }, now + 5000)
  clock.time += 60_000
  for (const state of ['elapsed', 'paused']) {
    const command = prepare(draft, clock.time)
    assert.ok(command && 'kind' in command.action)
    const server = store.event('a', s.id, command.key, command.revision, command.action)
    assert.equal(server.timers[0]?.state, state)
    if (state === 'paused') assert.equal(server.timers[0]?.remainingMs, 5000)
    draft.queue.shift()
  }
})

test('timer observation dates cannot extend a deadline beyond server receipt', (t) => {
  const { store } = setup(t)
  const session = store.start('a', randomUUID(), snapshot())
  const timer = {
    kind: 'timer_start',
    timerId: randomUUID(),
    stepId: 'prepare',
    label: 'Rice',
    durationMs: 10_000,
    elapsedMs: 0,
  } as const
  const current = store.event('a', session.id, randomUUID(), session.revision, {
    ...timer,
    observedAt: now + 75_000,
  })
  assert.equal(current.timers[0]?.deadline, now + 10_000)
  assert.throws(() => editTimer(session, { ...timer, observedAt: -1 }, now))
  assert.throws(() => editTimer(session, { ...timer, observedAt: 1.5 }, now))
})
