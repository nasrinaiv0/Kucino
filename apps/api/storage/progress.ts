import { isDeepStrictEqual } from 'node:util'
import { scaleRecipe, validPortions } from '../../../packages/calculation/scale.ts'
import type { Finish, Progress, Scaled, Session } from '../../../packages/contracts/cooking.ts'
import { StoreError } from './errors.ts'
import { editTimer } from './timers.ts'

export function checkSnapshot(snapshot: Scaled) {
  const { recipe, locale, portions } = snapshot
  const { ingredients, steps } = recipe
  if (
    (locale !== 'en' && locale !== 'fil' && locale !== 'it') ||
    !validPortions(recipe, portions) ||
    !steps.length ||
    !ingredients.length ||
    new Set(steps.map((s) => s.id)).size !== steps.length ||
    new Set(ingredients.map((line) => line.id)).size !== ingredients.length ||
    !isDeepStrictEqual(snapshot.lines, scaleRecipe(recipe, portions, locale).lines)
  ) {
    throw new StoreError(422, 'invalid_snapshot')
  }
}

export function checkFinish(session: Session, finish: Finish) {
  const { confirmCooked, consumePantry, actualPortions, notes } = finish
  const { recipe } = session.snapshot
  if (
    confirmCooked !== true ||
    typeof consumePantry !== 'boolean' ||
    !validPortions(recipe, actualPortions) ||
    (notes !== undefined && (typeof notes !== 'string' || notes.length > 500 || notes.includes('\0')))
  ) {
    throw new StoreError(422, 'invalid_finish')
  }
  if (recipe.steps.some((step) => step.critical && !session.completedSteps.includes(step.id))) {
    throw new StoreError(422, 'critical_steps')
  }
  if (consumePantry && actualPortions !== session.snapshot.portions)
    throw new StoreError(409, 'pantry_conflict')
}

export function progress(session: Session, event: Progress, at: number) {
  const invalid = new StoreError(422, 'invalid_event')
  if ('stepId' in event && !session.snapshot.recipe.steps.some((step) => step.id === event.stepId))
    throw invalid
  switch (event.kind) {
    case 'step':
      if (session.currentStep !== event.stepId) session.playbackMs = 0
      session.currentStep = event.stepId
      break
    case 'check': {
      if (typeof event.done !== 'boolean') throw invalid
      const checked = new Set(session.completedSteps)
      if (event.done) checked.add(event.stepId)
      else checked.delete(event.stepId)
      session.completedSteps = [...checked]
      break
    }
    case 'playback':
      if (!Number.isSafeInteger(event.positionMs) || event.positionMs < 0 || event.positionMs > 86_400_000)
        throw invalid
      session.playbackMs = event.positionMs
      break
    case 'pause':
      if (session.state !== 'in_progress') throw invalid
      session.state = 'paused'
      break
    case 'resume':
      if (session.state !== 'paused') throw invalid
      session.state = 'in_progress'
      break
    case 'abandon':
      session.state = 'abandoned'
      break
    case 'timer_start':
    case 'timer_pause':
    case 'timer_resume':
    case 'timer_reset':
    case 'timer_cancel':
      editTimer(session, event, at)
      break
    default:
      throw invalid
  }
}
