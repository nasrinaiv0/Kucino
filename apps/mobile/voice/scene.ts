/** What a spoken question can be answered from: the step on the screen, the recipe, the timers. */
import type { Scaled, Session, Timer } from '../../../packages/contracts/cooking.ts'
import type { Kitchen } from '../data.ts'
import { local } from '../ui.ts'
import type { Scene } from './answer.ts'

/** What is left on a timer. A clock set back never adds time. */
export function remain(timer: Timer, now: number) {
  return Math.max(
    0,
    timer.deadline !== null ? Math.min(timer.remainingMs, timer.deadline - now) : timer.remainingMs,
  )
}
export function sceneOf(kitchen: Kitchen, session: Session, { recipe, lines }: Scaled): Scene {
  const at = recipe.steps.findIndex(({ id }) => id === session.currentStep)
  const step = recipe.steps[at]
  const next = recipe.steps[at + 1]
  const things = lines.map(({ id, label, measurement }) => ({ id, name: label, amount: measurement }))
  return {
    step: at + 1,
    steps: recipe.steps.length,
    title: step ? local(step.title) : '',
    next: next ? local(next.title) : null,
    here: things.filter(({ id }) => step?.lines.includes(id)),
    all: things,
    seconds: step?.seconds ?? null,
    clocks: session.timers
      .filter(({ state }) => state !== 'canceled')
      .map((timer) => ({
        name: timer.label,
        ms: remain(timer, kitchen.now()),
        running: timer.state === 'running',
      })),
    unsure: !!kitchen.recovery?.uncertain(),
    check: local(recipe.safety),
    allergens: recipe.allergens.map(local),
    tools: recipe.equipment.map(local),
  }
}
