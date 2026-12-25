/** A soft kitchen bell, made from a few fading tones, so no sound file has to load. */
import { say } from '../shell/phone.ts'

/** When each of the two notes is struck, in seconds. The pair comes twice. */
const STRIKES = [
  [784, 0],
  [1047, 0.24],
  [784, 1.4],
  [1047, 1.64],
] as const
/** What makes a tone a bell: quieter, higher tones that are not whole multiples of the first. */
const TONES = [
  [1, 0.34],
  [2.76, 0.08],
  [5.4, 0.02],
] as const
const FADE = 1.6
const SILENT = 0.0001

let sound: AudioContext | null = null

/** A page may sound only after a tap, so a tap gets the bell ready. It then rests until needed. */
export function readyBell() {
  if (sound) return
  try {
    const made = new AudioContext()
    sound = made
    void made.resume().then(
      () => made.suspend(),
      () => {},
    )
  } catch {
    /* A phone without this sound still shows the words and knocks in the hand. */
  }
}
function strike(on: AudioContext, pitch: number, at: number) {
  for (const [times, loud] of TONES) {
    const tone = on.createOscillator()
    const level = on.createGain()
    tone.frequency.value = pitch * times
    level.gain.setValueAtTime(SILENT, at)
    level.gain.exponentialRampToValueAtTime(loud, at + 0.012)
    level.gain.exponentialRampToValueAtTime(SILENT, at + FADE)
    tone.connect(level).connect(on.destination)
    tone.start(at)
    tone.stop(at + FADE)
  }
}
/** Rings, and knocks in the hand. The phone's own volume and silent switch still decide. */
export async function ring() {
  say('touch:done')
  if ('vibrate' in navigator) navigator.vibrate([160, 90, 160])
  if (!sound) return
  const on = sound
  try {
    await on.resume()
    const now = on.currentTime + 0.05
    for (const [pitch, after] of STRIKES) strike(on, pitch, now + after)
  } catch {
    /* The words on the screen say the same. */
  }
}
