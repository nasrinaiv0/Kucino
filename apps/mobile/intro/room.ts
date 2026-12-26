/**
 * The room the welcome is heard in: one Web Audio context, with the kitchen on a level of its
 * own so that it can step back while someone speaks. The phone's volume and silent switch
 * stay in charge of all of it.
 */
import type { Player, Take } from '../voice/recorded.ts'

/** The kitchen's share of its level while someone speaks. */
const UNDER = 0.6
/** Seconds over which a sound is cut or held, so that it never clicks. */
const EDGE = 0.05
/** The bed is heard from two places in its loop at once, one for each ear, which makes it wide. */
const APART = 0.43

/** A browser may refuse any of these once the page is on its way out. Nothing depends on it. */
const quietly = (asked: Promise<unknown>) => void asked.catch(() => {})

/** Must be called from a press: before one, a browser allows no sound. */
export function openRoom() {
  const context = new AudioContext()
  const out = context.createGain()
  const kitchen = context.createGain()
  kitchen.connect(out).connect(context.destination)
  let held = false
  let running = false
  // Whether it was this app that stopped the sound. The browser tells of it later, perhaps
  // only once the person has gone on, and that must not be taken for a phone call.
  let asleep = false
  let resting = 0
  let lost = () => {}
  const started = context.resume()
  quietly(started)
  /** Moves a level smoothly from wherever it is, and is all but there after this many seconds. */
  const glide = (level: AudioParam, to: number, seconds: number) =>
    level.setTargetAtTime(to, context.currentTime, seconds / 3)
  function begin(sound: AudioBuffer, [from, length]: Take, level: number, into: AudioNode, wait: number) {
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = sound
    gain.gain.value = level
    source.connect(gain).connect(into)
    source.start(context.currentTime + wait, from, length)
    return { source, gain }
  }
  function sleep() {
    asleep = true
    quietly(context.suspend())
  }
  function hold(atOnce = false) {
    if (held) return
    held = true
    if (atOnce) return sleep()
    glide(out.gain, 0, EDGE)
    resting = window.setTimeout(sleep, EDGE * 1500)
  }
  function go() {
    if (!held) return
    held = false
    clearTimeout(resting)
    quietly(
      context.resume().then(() => {
        asleep = false
      }),
    )
    glide(out.gain, 1, EDGE)
  }
  context.addEventListener('statechange', () => {
    if (context.state === 'running') {
      running = true
      asleep = false
      // After a phone call an iPhone gives the sound back by itself. The film may still be paused.
      if (held) sleep()
    } else if (running && !held && !asleep && context.state !== 'closed') lost()
  })
  return {
    /** Kept once the browser has let sound through. */
    started,
    hold,
    go,
    /** The recorded voice, spoken in this room. */
    player: (words: AudioBuffer): Player => ({
      play(take, done) {
        const { source, gain } = begin(words, take, 1, out, 0)
        source.onended = done
        return () => {
          source.onended = null
          glide(gain.gain, 0, EDGE)
          source.stop(context.currentTime + EDGE)
        }
      },
      hold: () => hold(),
      go,
      watch(told) {
        lost = told
      },
    }),
    /** One sound of the kitchen, after so many seconds. */
    play(sound: AudioBuffer, take: Take, level: number, wait: number) {
      begin(sound, take, level, kitchen, wait)
    },
    /** What lies under everything, round and round, until the room closes. */
    bed(sound: AudioBuffer, [from, length]: Take, level: number) {
      const ears = context.createChannelMerger(2)
      const gain = context.createGain()
      gain.gain.value = 0
      ears.connect(gain).connect(kitchen)
      for (const ear of [0, 1]) {
        const source = context.createBufferSource()
        source.buffer = sound
        source.loop = true
        source.loopStart = from
        source.loopEnd = from + length
        source.connect(ears, 0, ear)
        source.start(context.currentTime, from + ear * length * APART)
      }
      glide(gain.gain, level, 2)
    },
    /** The kitchen steps back for a voice, quickly, and comes forward again slowly. */
    duck: (speaking: boolean) => glide(kitchen.gain, speaking ? UNDER : 1, speaking ? 0.25 : 0.7),
    fade: (seconds: number) => glide(out.gain, 0, seconds),
    close() {
      clearTimeout(resting)
      if (context.state !== 'closed') quietly(context.close())
    },
  }
}
export type Room = ReturnType<typeof openRoom>
