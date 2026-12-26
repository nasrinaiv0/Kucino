import { parentPort, workerData } from 'node:worker_threads'
import { Store, StoreError } from '../../apps/api/store.ts'
import { consume } from './fixture.ts'

const { path, gate, request } = workerData
const store = new Store(path, () => true)
// Release both workers only when both independent connections are ready.
const barrier = new Int32Array(gate)
if (Atomics.add(barrier, 0, 1) === 0) {
  if (Atomics.wait(barrier, 0, 1, 5_000) === 'timed-out') throw new Error('Missing contender')
} else Atomics.notify(barrier, 0)
let outcome: string
try {
  outcome = store.complete('a', request.id, request.key, 2, { ...consume, notes: request.notes }).state
} catch (err) {
  if (!(err instanceof StoreError)) throw err
  outcome = err.code
} finally {
  store.close()
}
parentPort?.postMessage(outcome)
