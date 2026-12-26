import type { Progress, Session, Timer } from '../contracts/cooking.ts'

export type TimerEvent = Extract<Progress, { timerId: string }>

function remaining(timer: Timer, at: number) {
  return Math.max(0, Math.min(timer.remainingMs, (timer.deadline ?? at) - at))
}

function stop(timer: Timer, state: 'elapsed' | 'canceled') {
  timer.state = state
  timer.remainingMs = 0
  timer.deadline = null
}

// Project only on detached rows. There are no tick writes or timer-driven completions.
export function project(session: Session, at: number): Session {
  const terminal = session.state === 'completed' || session.state === 'abandoned'
  for (const timer of session.timers) {
    if (timer.state === 'running') {
      timer.remainingMs = remaining(timer, at)
      if (!timer.remainingMs) stop(timer, 'elapsed')
    }
    if (terminal && (timer.state === 'running' || timer.state === 'paused')) stop(timer, 'canceled')
  }
  return session
}

function milliseconds(value: number, min: number, max: number) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new RangeError('Invalid timer transition')
  return value
}

function run(timer: Timer, at: number, elapsedMs: number, observedAt = at) {
  timer.remainingMs -= milliseconds(elapsedMs, 0, timer.remainingMs)
  // Bound an advisory client time to one maximum duration before receipt.
  // A future device clock can never extend a timer. Keep the initial remainder
  // for a locally paused event that may still be waiting behind this command.
  const start = Math.max(at - 86_400_000, Math.min(at, milliseconds(observedAt, 0, Number.MAX_SAFE_INTEGER)))
  timer.deadline = start + timer.remainingMs
  timer.state = 'running'
  if (!timer.remainingMs) stop(timer, 'elapsed')
}

export function editTimer(session: Session, event: TimerEvent, at: number) {
  const invalid = new RangeError('Invalid timer transition')
  if (typeof event.timerId !== 'string' || !event.timerId) throw invalid
  const timerId = event.timerId.toLowerCase()
  const timer = session.timers.find((t) => t.id === timerId)
  if (event.kind === 'timer_start') {
    const { stepId, label, durationMs, elapsedMs } = event
    if (
      timer ||
      session.timers.length >= 32 ||
      typeof label !== 'string' ||
      !label.trim() ||
      label.length > 80 ||
      /[\p{Cc}\p{Bidi_Control}]/u.test(label)
    )
      throw invalid
    milliseconds(durationMs, 1000, 86_400_000)
    const started: Timer = {
      id: timerId,
      stepId,
      label,
      state: 'running',
      generation: 1,
      durationMs,
      remainingMs: durationMs,
      deadline: null,
    }
    run(started, at, elapsedMs, event.observedAt)
    session.timers.push(started)
    return
  }
  if (
    !timer ||
    (event.remainingMs !== undefined && event.kind !== 'timer_pause') ||
    ((event.elapsedMs !== undefined || event.observedAt !== undefined) &&
      event.kind !== 'timer_resume' &&
      event.kind !== 'timer_reset')
  )
    throw invalid
  switch (event.kind) {
    case 'timer_pause':
      if (timer.state !== 'running') throw invalid
      if (event.remainingMs === 0) {
        stop(timer, 'elapsed')
        break
      }
      // An offline pause may arrive after the original deadline. It cannot undo
      // elapsed time already accounted for at the last start or resume.
      timer.remainingMs = milliseconds(event.remainingMs ?? remaining(timer, at), 1, timer.remainingMs)
      timer.state = 'paused'
      timer.deadline = null
      break
    case 'timer_resume':
      if (timer.state !== 'paused') throw invalid
      run(timer, at, event.elapsedMs ?? 0, event.observedAt)
      break
    case 'timer_reset':
      timer.generation++
      timer.remainingMs = timer.durationMs
      run(timer, at, event.elapsedMs ?? 0, event.observedAt)
      break
    case 'timer_cancel':
      if (timer.state === 'canceled') throw invalid
      stop(timer, 'canceled')
      break
    default:
      throw invalid
  }
}
