/**
 * Reads lines aloud one at a time and remembers where it is, so a pause can pick up where it
 * left off. It knows nothing about cooking: a pause here never touches a timer.
 */
import type { Voice } from './driver.ts'

export type Telling = { state: 'idle' | 'speaking' | 'paused'; line: number; rate: number }
export const RATES = [0.85, 1, 1.2] as const
const NORMAL = 1

export function narrator(voice: Voice, show: (telling: Telling) => void) {
  let lines: readonly string[] = []
  let at = 0
  let state: Telling['state'] = 'idle'
  let rate: number = NORMAL
  // Whether the line at hand has been started, so that a pause has something to resume.
  let begun = false
  const tell = () => show({ state, line: at, rate })
  const say = () => {
    const line = lines[at]
    if (line === undefined) {
      state = 'idle'
      at = 0
      begun = false
    } else {
      state = 'speaking'
      begun = true
      voice.speak(line, rate)
    }
    tell()
  }
  // Nothing is sent to a voice that is not speaking: until asked, the app stays untouched.
  const hush = () => {
    if (state !== 'idle') voice.stop()
  }
  const unwatch = voice.watch((event) => {
    if (state !== 'speaking') return
    if (event.event === 'spoken') {
      at += 1
      say()
    }
    // A phone call or another app took the sound. The place is kept.
    if (event.event === 'interrupted') {
      state = 'paused'
      tell()
    }
  })
  return {
    get telling(): Telling {
      return { state, line: at, rate }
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
      state = 'paused'
      tell()
    },
    pause() {
      if (state !== 'speaking') return
      state = 'paused'
      voice.pause()
      tell()
    },
    resume() {
      if (state !== 'paused') return
      // Where the device cannot hold a pause mid-sentence, the sentence is read again.
      if (voice.holds && begun) {
        state = 'speaking'
        voice.resume()
        tell()
      } else say()
    },
    faster() {
      rate = RATES[(RATES.findIndex((one) => one === rate) + 1) % RATES.length] ?? NORMAL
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
