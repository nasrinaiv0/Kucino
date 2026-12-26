/**
 * What the kitchen sounds like at each moment of the welcome. A sound comes with the picture
 * it belongs to (scenes.ts), or in the quiet between two lines. How each was made is in
 * tools/voice/kitchen.py; here is only when it is heard, and how loud.
 */
import type { Step } from './steps.ts'

/** The bed that lies under the whole film, from the door to the fade. */
export const BED = 'simmer'
export type Sound = 'door' | 'shut' | 'rice' | 'garlic' | 'lid' | 'plates' | 'water' | 'sizzle' | 'air'
/** `after` is in milliseconds. A `level` of 1 is close to the voice itself. */
export type Cue = { readonly sound: Sound; readonly after: number; readonly level: number }

/** By line and phrase. The pictures of each are in scenes.ts. */
const SAID: Readonly<Record<string, readonly Cue[]>> = {
  // The voice waits for the door: its first words come three quarters of a second later, while
  // the picture is walked into.
  '0.0': [
    { sound: 'door', after: 0, level: 1 },
    { sound: 'air', after: 250, level: 0.4 },
  ],
  '1.1': [
    { sound: 'rice', after: 150, level: 0.45 },
    { sound: 'garlic', after: 1150, level: 0.8 },
  ],
  // The dish opens: its lid, and the picture widening round what is inside.
  '2.1': [
    { sound: 'lid', after: 650, level: 0.5 },
    { sound: 'air', after: 550, level: 0.45 },
  ],
  // The dishes are still rising when they appear. They land a moment later.
  '3.1': [{ sound: 'plates', after: 350, level: 0.8 }],
  '4.0': [{ sound: 'water', after: 500, level: 0.6 }],
}
/** In the quiet after a line. */
const RESTING: Readonly<Record<number, readonly Cue[]>> = {
  0: [{ sound: 'shut', after: 60, level: 0.5 }],
  4: [{ sound: 'sizzle', after: 0, level: 0.55 }],
}
const NONE: readonly Cue[] = []

/**
 * The sounds that begin with this moment. Going on after a pause is not a new moment, since
 * a sound that was held goes on by itself, and neither is losing the voice in mid-phrase.
 */
export function cues(step: Step, before: Step): readonly Cue[] {
  if (before.kind === 'held') return NONE
  if (step.kind === 'saying') {
    if (before.kind === 'saying' && before.line === step.line && before.phrase === step.phrase) return NONE
    return SAID[`${step.line}.${step.phrase}`] ?? NONE
  }
  if (step.kind === 'breath' && before.kind !== 'breath') return RESTING[step.line] ?? NONE
  return NONE
}
