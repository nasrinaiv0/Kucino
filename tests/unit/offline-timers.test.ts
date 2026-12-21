import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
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
