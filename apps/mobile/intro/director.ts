/**
 * Runs the welcome: asks the voice for each line, keeps the captions' own time where there
 * is no voice, and gives way when a voice fails. It draws nothing and knows no pictures.
 * The voice is the one built for cooking (voice/narrator.ts), so a recorded voice could
 * later stand in behind the same `Voice` shape without a change here.
 */
import type { Voice } from '../voice/driver.ts'
import { type Narrator, narrator, type Telling } from '../voice/narrator.ts'
import { BREATH, LAST_BREATH, patience, readingTime } from './script.ts'
import { advance, DOOR, type Signal, type Step } from './steps.ts'

export type Timing = {
  now(): number
  /** Runs once after this long, unless the function it returns is called first. */
  after(ms: number, run: () => void): () => void
  /** Told of each new moment, after it has begun. */
  show(step: Step, before: Step): void
}
/** A voice that stops this soon after being asked has said nothing: it failed. */
const FALSE_START = 400

export function director(lines: readonly (readonly string[])[], { now, after, show }: Timing) {
  const shape = lines.map((line) => line.length)
  let step = DOOR
  let teller: Narrator | null = null
  let unwatch = () => {}
  let cancel = () => {}
  let asked = 0
  // Times the voice was cut off inside the phrase at hand.
  let cuts = 0

  function hush() {
    teller?.dispose()
    teller = null
    unwatch()
    unwatch = () => {}
  }
  function wait(ms: number, run: () => void) {
    cancel()
    cancel = after(ms, run)
  }
  function send(signal: Signal) {
    const before = step
    const next = advance(before, signal, shape)
    if (next === before) return
    step = next
    // Shown first, so that anything the voice answers at once is drawn after this moment.
    show(next, before)
    begin(next, before)
  }
  function begin(next: Step, before: Step) {
    // Whatever was being waited for belonged to the moment that has just ended.
    cancel()
    const at = next.kind === 'held' ? next.from : next
    if (at.kind !== 'saying' && at.kind !== 'breath') return hush()
    if (at.voice === 'silent') hush()
    if (next.kind === 'held') {
      if (at.kind === 'saying') teller?.pause()
    } else if (next.kind === 'breath') {
      const rest = next.line === lines.length - 1 ? LAST_BREATH : BREATH
      wait(rest, () => send({ kind: 'rested', line: next.line }))
    } else if (next.kind === 'saying') {
      const text = lines[next.line]?.[next.phrase] ?? ''
      const done = () => send({ kind: 'done', line: next.line, phrase: next.phrase })
      if (next.voice === 'silent') return wait(readingTime(text), done)
      asked = now()
      // Before the voice is asked: it may answer at once, and what follows then sets its own wait.
      wait(patience(text), () => {
        send({ kind: 'lost' })
        done()
      })
      // A pause goes on from its place. A new line is asked for. Inside a line the voice
      // goes from phrase to phrase by itself.
      if (before.kind === 'held') teller?.resume()
      else if (next.phrase === 0) teller?.read(lines[next.line] ?? [])
    }
  }
  /** What the voice reports. Only a phrase being read aloud has anything to learn from it. */
  function heard(telling: Telling) {
    if (step.kind !== 'saying' || step.voice !== 'spoken') return
    if (telling.state === 'paused') {
      // Nobody here asked for this pause. Once, part-way through, it is a phone call or
      // another app taking the sound. At the very start, or twice, the voice has failed.
      cuts += 1
      send(cuts > 1 || now() - asked < FALSE_START ? { kind: 'lost' } : { kind: 'hold', by: 'away' })
    } else if (telling.state === 'idle' || telling.line > step.phrase) {
      cuts = 0
      send({ kind: 'done', line: step.line, phrase: step.phrase })
    }
  }
  return {
    get step() {
      return step
    },
    /** From the door. Without a voice the captions run by themselves. */
    enter(voice: Voice | null) {
      if (step.kind !== 'door') return
      if (voice) {
        teller = narrator(voice, heard)
        unwatch = voice.watch((event) => {
          if (event.event === 'unavailable' || (event.event === 'refused' && event.what === 'speech'))
            send({ kind: 'lost' })
        })
      }
      send({ kind: 'enter', voice: voice ? 'spoken' : 'silent' })
    },
    hold: (by: 'person' | 'away') => send({ kind: 'hold', by }),
    resume: () => send({ kind: 'resume' }),
    skip: () => send({ kind: 'skip' }),
    /** The fade out is over. */
    left: () => send({ kind: 'left' }),
  }
}
export type Director = ReturnType<typeof director>
