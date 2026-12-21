import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { balances, consume, ready, seed, setup } from './fixture.ts'

type Request = { id: string; key: string; notes?: string }

async function race(path: string, first: Request, second: Request) {
  const gate = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)
  const workers = [first, second].map(
    (request) =>
      new Worker(new URL('./contender.ts', import.meta.url), { workerData: { path, gate, request } }),
  )
  try {
    const replies = await Promise.all(
      workers.map(async (worker) => {
        const [value] = await once(worker, 'message', { signal: AbortSignal.timeout(10_000) })
        return String(value)
      }),
    )
    return replies.sort()
  } finally {
    await Promise.all(workers.map((w) => w.terminate()))
  }
}

test('simultaneous duplicate finish commands acknowledge one history entry and one set of debits', async (t) => {
  const { path, store, db } = setup(t)
  seed(db)
  const request = { id: ready(store), key: randomUUID() }
  assert.deepEqual(await race(path, request, request), ['completed', 'completed'])
  assert.deepEqual(balances(db), [0, 0, 5, 12])
  assert.equal(store.history('a').length, 1)
  assert.equal(db.prepare("SELECT count(*) AS n FROM cooking_events WHERE operation='complete'").get()?.n, 1)
  assert.equal(db.prepare('SELECT count(*) AS n FROM inventory_movements').get()?.n, 2)
  assert.equal(db.prepare('SELECT count(*) AS n FROM outbox_events').get()?.n, 5)
})

test('concurrent conflicting intents cannot overwrite a confirmed history record', async (t) => {
  const { path, store, db } = setup(t)
  seed(db)
  const id = ready(store)
  assert.deepEqual(
    await race(path, { id, key: randomUUID(), notes: 'First' }, { id, key: randomUUID(), notes: 'Second' }),
    ['completed', 'terminal_conflict'],
  )
  assert.equal(store.history('a').length, 1)
  assert.deepEqual(balances(db), [0, 0, 5, 12])
})

test('two sessions racing for the last ingredient leave one active for explicit resolution', async (t) => {
  const { path, store, db } = setup(t)
  seed(db)
  const a = ready(store)
  const b = ready(store)
  assert.deepEqual(await race(path, { id: a, key: randomUUID() }, { id: b, key: randomUUID() }), [
    'completed',
    'pantry_conflict',
  ])
  assert.equal(store.active('a').length, 1)
  assert.equal(store.history('a').length, 1)
  assert.deepEqual(balances(db), [0, 0, 5, 12])
  assert.equal(db.prepare('SELECT count(*) AS n FROM inventory_movements').get()?.n, 2)
})

test('a crashed process preserves its acknowledged finish and rolls back the open transaction', (t) => {
  const { path, store, open, db } = setup(t)
  seed(db)
  const id = ready(store)
  const key = randomUUID()
  const child = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('./interrupted.ts', import.meta.url)), path, id, key],
    { timeout: 10_000, stdio: 'ignore' },
  )
  assert.equal(child.error, undefined)
  assert.equal(child.signal, 'SIGKILL')
  const restored = open()
  try {
    assert.equal(restored.get('a', id).state, 'completed')
    assert.equal(restored.complete('a', id, key, 2, consume).revision, 3)
    assert.equal(restored.history('a').length, 1)
    assert.deepEqual(restored.bookmarks('a'), [])
    assert.deepEqual(balances(db), [0, 0, 5, 12])
    assert.equal(db.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  } finally {
    restored.close()
  }
})
