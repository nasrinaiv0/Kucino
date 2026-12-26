import type { Amount, Line, Recipe } from './recipe.ts'

export type * from './recipe.ts'
export type Locale = 'en' | 'fil' | 'it'
export type Scaled = {
  recipe: Recipe
  locale: Locale
  // portions = requested servings if source yield known, otherwise number of batches. positive decimal (1 to 24 whole servings or 0.5 to 8 batches)
  portions: string
  lines: (Line & { scaled: Amount | null; label: string; measurement: string })[] // scaled has exact fractions/decimal strings using rational arithmetic
}
export type Timer = {
  id: string
  stepId: string
  label: string
  state: 'running' | 'paused' | 'elapsed' | 'canceled'
  deadline: number | null
  remainingMs: number
  durationMs: number
  generation: number
}
export type Session = {
  id: string
  revision: number
  snapshot: Scaled
  hash: string
  state: 'in_progress' | 'paused' | 'completed' | 'abandoned'
  currentStep: string
  completedSteps: string[]
  timers: Timer[]
  playbackMs: number
}
export type Progress =
  | { kind: 'step'; stepId: string }
  | { kind: 'check'; stepId: string; done: boolean }
  | { kind: 'playback'; positionMs: number }
  | { kind: 'pause' | 'resume' | 'abandon' }
  | {
      kind: 'timer_start'
      timerId: string
      stepId: string
      label: string
      durationMs: number
      elapsedMs: number
      observedAt?: number
    } // elapsedMs used for offline retry, bound it
  | {
      kind: 'timer_pause' | 'timer_resume' | 'timer_cancel' | 'timer_reset'
      timerId: string
      remainingMs?: number
      elapsedMs?: number
      observedAt?: number
    }
export type Finish = { confirmCooked: true; actualPortions: string; consumePantry: boolean; notes?: string } // require all critical checks completed; fail on mismatching pantry snapshot
export type History = {
  id: string
  sessionId: string
  recipeId: string
  version: string
  actualPortions: string
  completedAt: number
}
export type Bookmark = { recipeId: string; version: string }
/** How many people, never who. Zero also stands for too few to say. */
export type Popular = {
  /** The dish, whichever meat it is cooked with. */
  dish: string
  loved: number
  /** People who confirmed that they finished cooking it. */
  cooked: number
  /** People who cooked it and love it. */
  both: number
}
