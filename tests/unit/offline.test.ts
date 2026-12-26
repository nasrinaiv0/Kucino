import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { type TestContext, test } from 'node:test'
import { Offline, type Submit } from '../../apps/mobile/offline.ts'
import type { Session } from '../../packages/contracts/cooking.ts'
import { finish, now, setup, snapshot, verified } from '../storage/fixture.ts'

const grant = { account: 'a', serverNow: now, until: now + 86_400_000 }

async function client(t: TestContext) {
  const { store } = setup(t)
  const session = store.start('a', randomUUID(), snapshot())
  const control = { network: true, lostAck: false, status: 0 }
  const calls: Parameters<Submit>[] = []
  const submit: Submit = async (id, key, revision, action) => {
    calls.push([id, key, revision, structuredClone(action)])
    if (!control.network) throw new TypeError('offline')
    if (control.status) throw Object.assign(new Error('rejected'), { status: control.status })
    const result =
      'kind' in action
        ? store.event('a', id, key, revision, action)
        : store.complete('a', id, key, revision, action)
    if (control.lostAck) throw new TypeError('connection interrupted')
    return result
  }
  const offline = await Offline.open(grant, submit)
  assert.ok(offline)
  t.after(() => Offline.clear())
  await offline.remember(session)
  return { offline, session, store, control, calls, submit }
}

test('a lost finish response is replayed with the exact key and intent and one real history row', async (t) => {
  const { offline, session, store, control, calls } = await client(t)
  const checked = await offline.apply(session, verified)
  control.lostAck = true
  const intent = { ...finish, notes: 'cooking note' }
  const pending = await offline.apply(checked, intent)
  intent.notes = 'edited after enqueue'
  assert.equal(pending.state, 'in_progress')
  assert.equal(await offline.pendingTerminal(session.id), 'finish')
  assert.equal((await offline.recoverable(session.id))?.notes, 'cooking note')
  assert.equal(await offline.pending(), 1)
  assert.equal(store.history('a').length, 1)
  await assert.rejects(offline.apply(pending, finish), { status: 409 })
  control.lostAck = false
  await offline.sync()
  assert.deepEqual(calls[2], calls[1])
  assert.equal(await offline.pending(), 0)
  assert.deepEqual(await offline.sessions(), [])
  assert.equal(store.history('a').length, 1)
})

test('offline progress stays separate per session, survives a stale refresh and drains in revision order', async (t) => {
  const { offline, session, store, control, calls } = await client(t)
  const another = store.start('a', randomUUID(), snapshot('v2'))
  await offline.remember(another)
  control.network = false
  const moved = await offline.apply(session, { kind: 'step', stepId: 'verify' })
  const checked = await offline.apply(moved, verified)
  await offline.apply(checked, { kind: 'playback', positionMs: 430 })
  assert.equal(await offline.pending(), 3)
  const stale = await offline.remember(session)
  assert.equal(stale.playbackMs, 430)
  assert.equal(stale.revision, 4)
  assert.deepEqual(stale.completedSteps, ['verify'])
  const before = (await offline.sessions()).find((row) => row.id === another.id)
  assert.deepEqual(before, another)
  control.network = true
  calls.length = 0
  await offline.sync()
  assert.deepEqual(
    calls.map((row) => row[2]),
    [1, 2, 3],
  )
  assert.deepEqual(store.get('a', session.id), stale)
  assert.equal(await offline.pending(), 0)
  const old = await offline.remember(session)
  assert.equal(old.revision, 4)
})

test('two-device conflict preserves pending notes until an explicit server choice', async (t) => {
  const { offline, session, store, control } = await client(t)
  const checked = await offline.apply(session, verified)
  control.network = false
  await offline.apply(checked, { ...finish, notes: 'recover me' })
  const server = store.event('a', session.id, randomUUID(), 2, { kind: 'pause' })
  control.network = true
  await assert.rejects(offline.sync(), { status: 409 })
  assert.deepEqual(await offline.conflicts(), [session.id])
  await offline.remember(server)
  assert.equal((await offline.recoverable(session.id))?.notes, 'recover me')
  assert.equal(await offline.pending(), 1)
  assert.deepEqual(store.history('a'), [])
  assert.deepEqual(await offline.remember(server, true), server)
  assert.deepEqual(await offline.conflicts(), [])
  assert.equal(await offline.pending(), 0)
  assert.equal(await offline.recoverable(session.id), null)
})

test('permanent validation rejection stops replay while a server outage remains pending', async (t) => {
  const { offline, session, control, calls } = await client(t)
  control.status = 503
  await offline.apply(session, verified)
  assert.equal(await offline.pending(), 1)
  assert.deepEqual(await offline.conflicts(), [])
  control.status = 422
  await assert.rejects(offline.sync(), { status: 422 })
  const length = calls.length
  await assert.rejects(offline.sync(), { status: 422 })
  assert.equal(calls.length, length)
  assert.deepEqual(await offline.conflicts(), [session.id])
})

test('an API denial or profile switch makes a stale instance unusable', async (t) => {
  const { offline, session, control, submit } = await client(t)
  await offline.set('prefs', { locale: 'it' })
  control.status = 403
  await assert.rejects(offline.apply(session, verified), { status: 403 })
  await assert.rejects(offline.get('prefs'), { status: 401 })
  const other = await Offline.open({ ...grant, account: 'b' }, submit)
  assert.ok(other)
  assert.deepEqual(await other.sessions(), [])
  assert.equal(await other.get('prefs'), undefined)
  await assert.rejects(offline.set('prefs', 'stale'), { status: 401 })
  await Offline.clear()
  await assert.rejects(other.sessions(), { status: 401 })
})

test('memory mode reports volatility and refuses a missing or invalid offline grant', async (t) => {
  const { offline, submit } = await client(t)
  assert.equal(offline.persistent, false)
  assert.equal(await Offline.open(null, submit), null)
  assert.equal(await Offline.open({ ...grant, until: now }, submit), null)
  const input = { locale: 'it' }
  await offline.set('preferences', input)
  input.locale = 'fil'
  assert.deepEqual(await offline.get('preferences'), { locale: 'it' })
  await assert.rejects(offline.set('huge', 'x'.repeat(2_100_000)))
  assert.equal(await offline.get('huge'), undefined)
})

test('neither elapsed time nor an unchecked critical step can silently finish cooking', async (t) => {
  const { offline, session, control, store } = await client(t)
  control.network = false
  await assert.rejects(offline.apply(session, finish), { status: 422 })
  await assert.rejects(offline.apply(session, { kind: 'step', stepId: 'unknown' }), { status: 422 })
  const timerId = randomUUID()
  const withTimer = await offline.apply(session, {
    kind: 'timer_start',
    timerId,
    label: 'Timer',
    stepId: 'prepare',
    durationMs: 2000,
    elapsedMs: 2000,
  })
  assert.equal(withTimer.timers[0]?.state, 'elapsed')
  assert.deepEqual(withTimer.completedSteps, [])
  assert.deepEqual(store.history('a'), [])
  await offline.apply(withTimer, { kind: 'abandon' })
  assert.equal(await offline.pendingTerminal(session.id), 'abandon')
  control.network = true
  await offline.sync()
  assert.equal(store.get('a', session.id).state, 'abandoned')
  assert.deepEqual(await offline.sessions(), [])
})

test('a stale server session cannot replace an immutable snapshot with a different recipe', async (t) => {
  const { offline, session } = await client(t)
  const different: Session = { ...session, snapshot: snapshot('v2'), hash: 'f'.repeat(64) }
  await assert.rejects(offline.remember(different), { status: 409 })
  assert.deepEqual(await offline.sessions(), [session])
})
