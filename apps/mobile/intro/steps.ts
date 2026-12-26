/**
 * Where the welcome is, as one value that cannot describe a moment that does not exist:
 * there is no pause without a place to return to, and no line without a phrase.
 * `advance` is the only way from one moment to the next, and it touches nothing else.
 */
export type Voiced = 'spoken' | 'silent'
export type Why = 'finished' | 'skipped'
/** A phrase is on screen, read by the voice or left up for its reading time. */
export type Saying = { kind: 'saying'; line: number; phrase: number; voice: Voiced }
/** The quiet after a line. */
export type Breath = { kind: 'breath'; line: number; voice: Voiced }
export type Step =
  /** Still and silent, until a press allows sound. */
  | { kind: 'door' }
  | Saying
  | Breath
  /** Paused by the person, or because the app went out of sight. */
  | { kind: 'held'; from: Saying | Breath; by: 'person' | 'away' }
  /** Fading out. */
  | { kind: 'leaving'; why: Why }
  | { kind: 'gone'; why: Why }
export type Signal =
  | { kind: 'enter'; voice: Voiced }
  /** This phrase has been said, or has been up long enough. */
  | { kind: 'done'; line: number; phrase: number }
  | { kind: 'rested'; line: number }
  /** The voice failed. Captions keep their own time from here. */
  | { kind: 'lost' }
  | { kind: 'hold'; by: 'person' | 'away' }
  | { kind: 'resume' }
  | { kind: 'skip' }
  /** The fade out is over. */
  | { kind: 'left' }

export const DOOR: Step = { kind: 'door' }

/** The first phrase of this line, or of the next line that has any, or the end. */
function begin(line: number, voice: Voiced, shape: readonly number[]): Step {
  for (let at = line; at < shape.length; at++)
    if ((shape[at] ?? 0) > 0) return { kind: 'saying', line: at, phrase: 0, voice }
  return { kind: 'leaving', why: 'finished' }
}
/**
 * The moment after this one. `shape` is the number of phrases in each line. A signal that
 * does not belong to this moment, such as the end of a phrase that was skipped, gives back
 * the very same step, so a caller can tell that nothing happened.
 */
export function advance(step: Step, signal: Signal, shape: readonly number[]): Step {
  if (step.kind === 'gone') return step
  if (step.kind === 'leaving') return signal.kind === 'left' ? { kind: 'gone', why: step.why } : step
  if (signal.kind === 'skip') return { kind: 'leaving', why: 'skipped' }
  switch (step.kind) {
    case 'door':
      return signal.kind === 'enter' ? begin(0, signal.voice, shape) : step
    case 'saying':
      if (signal.kind === 'done' && signal.line === step.line && signal.phrase === step.phrase)
        return step.phrase + 1 < (shape[step.line] ?? 0)
          ? { ...step, phrase: step.phrase + 1 }
          : { kind: 'breath', line: step.line, voice: step.voice }
      break
    case 'breath':
      if (signal.kind === 'rested' && signal.line === step.line)
        return begin(step.line + 1, step.voice, shape)
      break
    case 'held':
      if (signal.kind === 'resume') return step.from
      if (signal.kind === 'lost' && step.from.voice === 'spoken')
        return { ...step, from: { ...step.from, voice: 'silent' } }
      return step
  }
  if (signal.kind === 'hold') return { kind: 'held', from: step, by: signal.by }
  if (signal.kind === 'lost' && step.voice === 'spoken') return { ...step, voice: 'silent' }
  return step
}
