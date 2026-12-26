/**
 * Reads lines aloud one at a time and remembers where it is, so a pause can pick up where it
 * left off. It knows nothing about cooking: a pause here never touches a timer.
 */
import type { Voice } from './driver.ts'

/**
 * How the reading of the lines stands. `aside` is set while an answer to a question is being
 * said instead; `state` is then what the reading goes back to.
 */
export type Telling = { state: 'idle' | 'speaking' | 'paused'; line: number; rate: number; aside: boolean }
export const RATES: readonly number[] = [0.85, 1, 1.2]
const NORMAL = 1

export function narrator(voice: Voice, show: (telling: Telling) => void) {
  let lines: readonly string[] = []
  let at = 0
  let state: Telling['state'] = 'idle'
  let rate: number = NORMAL
  // Whether the line at hand has been started, so that a pause has something to resume.
  let begun = false
  // Whether that line came to its end while the pause was on its way to the voice. An iPhone
  // pauses only at the end of a word, which may be the last one, and then nothing is left to resume.
  let ended = false
  // While an answer is being said: what the reading goes back to afterwards.
  let after: Telling['state'] | null = null
  let saying = ''
  const utter = (text: string) => {
    saying = text
    voice.speak(text, rate)
  }
  const telling = (): Telling => ({ state: after ?? state, line: at, rate, aside: after !== null })
  const tell = () => show(telling())
  const say = () => {
    ended = false
    const line = lines[at]
    if (line === undefined) {
      state = 'idle'
      at = 0
      begun = false
    } else {
      state = 'speaking'
      begun = true
      utter(line)
    }
    tell()
  }
  // Nothing is sent to a voice that is not speaking: until asked, the app stays untouched.
  const hush = () => {
    if (state !== 'idle') voice.stop()
    after = null
  }
  /** The answer is over. The line it cut into is read again from its start. */
  const back = (to: Telling['state']) => {
    after = null
    begun = false
    if (to === 'speaking') return say()
    state = to
    tell()
  }
  const unwatch = voice.watch((event) => {
    if (state === 'paused' && begun && event.event === 'spoken') ended = true
    if (state !== 'speaking') return
    if (event.event === 'spoken') {
      if (after) return back(after)
      at += 1
      say()
    }
    // A phone call or another app took the sound. The place is kept.
    if (event.event === 'interrupted') {
      if (after) return back(after === 'idle' ? 'idle' : 'paused')
      state = 'paused'
      tell()
    }
  })
  return {
    get telling() {
      return telling()
    },
    /** Whether anything is being said at this moment, a line or an answer. */
    get talking() {
      return state === 'speaking'
    },
    /** The words being said, or said last. */
    get words() {
      return saying
    },
    /** Whether the step is being read, or will be once an answer is over. */
    get goesOn() {
      return state === 'speaking' && (after === null || after === 'speaking')
    },
    /** Says one thing in between, then goes back to reading, or to the quiet there was. */
    aside(text: string, goOn: boolean) {
      const to = goOn ? 'speaking' : state === 'speaking' ? (after ?? 'paused') : state
      hush()
      after = to
      state = 'speaking'
      utter(text)
      tell()
    },
    /** Starts these lines from the first. */
    read(next: readonly string[]) {
      hush()
      lines = next
      at = 0
      say()
    },
    /** Takes new lines without a sound, for a pause that should resume on them. */
    hold(next: readonly string[]) {
      hush()
      lines = next
      at = 0
      begun = false
      ended = false
      state = 'paused'
      tell()
    },
    pause() {
      if (state !== 'speaking') return
      if (after) {
        const to = after === 'idle' ? 'idle' : 'paused'
        hush()
        return back(to)
      }
      state = 'paused'
      voice.pause()
      tell()
    },
    resume() {
      // Asked for in the middle of an answer: the answer ends and the reading goes on.
      if (after) {
        hush()
        return back('speaking')
      }
      if (state !== 'paused') return
      if (ended) {
        at += 1
        return say()
      }
      // Where the device cannot hold a pause mid-sentence, the sentence is read again.
      if (voice.holds && begun) {
        state = 'speaking'
        voice.resume()
        tell()
      } else say()
    },
    faster() {
      rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length] ?? NORMAL
      tell()
    },
    stop() {
      hush()
      state = 'idle'
      at = 0
      begun = false
      tell()
    },
    dispose() {
      hush()
      unwatch()
    },
  }
}
export type Narrator = ReturnType<typeof narrator>
