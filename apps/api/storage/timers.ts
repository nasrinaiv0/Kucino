import type { Session } from '../../../packages/contracts/cooking.ts'
import { type TimerEvent, editTimer as transition } from '../../../packages/domain/timers.ts'
import { StoreError } from './errors.ts'
import { isUuid } from './identity.ts'

export { project } from '../../../packages/domain/timers.ts'

// Anchor the server clock to a UTC instant. Clock adjustments during a process
// lifetime must not extend a running timer.
export function serverClock() {
  const epoch = Date.now()
  const start = process.hrtime.bigint()
  return () => epoch + Number((process.hrtime.bigint() - start) / 1_000_000n)
}

export function editTimer(session: Session, event: TimerEvent, at: number) {
  if (!isUuid(event.timerId)) throw new StoreError(422, 'invalid_event')
  try {
    transition(session, event, at)
  } catch (error) {
    if (error instanceof RangeError) throw new StoreError(422, 'invalid_event')
    throw error
  }
}
