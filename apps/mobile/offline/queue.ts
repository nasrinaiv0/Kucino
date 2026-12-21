import { validPortions } from '../../../packages/calculation/scale.ts'
import type { Finish, Progress, Session } from '../../../packages/contracts/cooking.ts'
import { editTimer, project } from '../../../packages/domain/timers.ts'

export type Action = Progress | Finish
export type Submit = (id: string, key: string, revision: number, action: Action) => Promise<Session>
type Command = {
  key: string
  revision: number
  action: Action
  at: number
  limit?: number
  prepared?: boolean
}
export type Draft = { view: Session; queue: Command[]; conflict?: number }

export function problem(status: number, code: string) {
  return Object.assign(new Error(code), { status, code })
}
export function terminal(draft: Draft | undefined) {
  const last = draft?.queue.at(-1)?.action
  if (!last) return null
  if (!('kind' in last)) return 'finish'
  return last.kind === 'abandon' ? 'abandon' : null
}

export function enqueue(draft: Draft, action: Action, at: number) {
  if (draft.conflict || terminal(draft)) throw problem(409, 'review_pending')
  if (draft.queue.length >= 128) throw problem(507, 'queue_full')
  const { view } = draft
  const { recipe } = view.snapshot
  const command: Command = { key: crypto.randomUUID(), revision: view.revision, action, at }
  if (!('kind' in action)) {
    if (
      action.confirmCooked !== true ||
      typeof action.consumePantry !== 'boolean' ||
      !validPortions(recipe, action.actualPortions) ||
      (action.notes?.length ?? 0) > 500
    )
      throw problem(422, 'invalid_finish')
    if (recipe.steps.some((step) => step.critical && !view.completedSteps.includes(step.id)))
      throw problem(422, 'critical_steps')
  } else if (action.kind !== 'abandon') {
    const invalid = problem(422, 'invalid_event')
    if ('stepId' in action && !recipe.steps.some((s) => s.id === action.stepId)) throw invalid
    switch (action.kind) {
      case 'step':
        if (view.currentStep !== action.stepId) view.playbackMs = 0
        view.currentStep = action.stepId
        break
      case 'check': {
        if (typeof action.done !== 'boolean') throw invalid
        const completed = new Set(view.completedSteps)
        if (action.done) completed.add(action.stepId)
        else completed.delete(action.stepId)
        view.completedSteps = [...completed]
        break
      }
      case 'playback':
        if (
          !Number.isSafeInteger(action.positionMs) ||
          action.positionMs < 0 ||
          action.positionMs > 86_400_000
        )
          throw invalid
        view.playbackMs = action.positionMs
        break
      case 'pause':
        if (view.state !== 'in_progress') throw invalid
        view.state = 'paused'
        break
      case 'resume':
        if (view.state !== 'paused') throw invalid
        view.state = 'in_progress'
        break
      default: {
        if (!('timerId' in action)) throw invalid
        const current = view.timers.find((t) => t.id === action.timerId)
        if (action.kind === 'timer_start') command.limit = action.durationMs
        if (action.kind === 'timer_reset') command.limit = current?.durationMs
        if (action.kind === 'timer_resume') command.limit = current?.remainingMs
        try {
          editTimer(view, action, at)
        } catch {
          throw invalid
        }
        if (action.kind === 'timer_pause' && current)
          command.action = { ...action, remainingMs: current.remainingMs }
      }
    }
    view.revision++
  }
  draft.queue.push(command)
}

// Fold the interval before the first attempted send into a running timer.
// Once prepared, the exact UUID and payload survive any lost response.
export function prepare(draft: Draft, now: number) {
  const command = draft.queue[0]
  if (!command || command.prepared) return command
  const { action, limit } = command
  if (limit !== undefined && 'kind' in action && 'timerId' in action) {
    const next = draft.queue.find(
      (other, i) => i > 0 && 'timerId' in other.action && other.action.timerId === action.timerId,
    )
    const paused =
      next?.action && 'kind' in next.action && next.action.kind === 'timer_pause'
        ? next.action.remainingMs
        : undefined
    const elapsed = (action.elapsedMs ?? 0) + Math.max(0, (next?.at ?? now) - command.at)
    command.action = {
      ...action,
      elapsedMs: paused === undefined ? Math.min(limit, elapsed) : limit - paused,
      // A pending pause/reset freezes the interval. Otherwise include transport
      // and retry time even if the first request never reached the server.
      ...(!next ? { observedAt: now } : {}),
    }
  }
  command.prepared = true
  return command
}

export function visible(draft: Draft, at: number) {
  return project(structuredClone(draft.view), at)
}
