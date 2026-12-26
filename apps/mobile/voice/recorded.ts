/**
 * A voice that was recorded beforehand, behind the same shape as the device's own. It is
 * only ever a nicer way of saying words the device could say too: where the recording is
 * missing, late or does not have the words, the device reads them, and all that follows, so
 * that one listener never hears two voices.
 */
import type { Voice, VoiceEvent } from './driver.ts'

/** A piece of a recording, in seconds. */
export type Take = readonly [from: number, length: number]
/** What plays a recording. Web Audio stands behind it (intro/room.ts). */
export type Player = {
  /** Plays one take, and calls `done` at its end unless the function it returns is called first. */
  play(take: Take, done: () => void): () => void
  /** Holds everything exactly where it is. */
  hold(): void
  go(): void
  /** Told when something other than this app took the sound, for instance a phone call. */
  watch(lost: () => void): void
}
export type Recording = { readonly takes: Readonly<Record<string, Take>>; readonly player: Player }

/** Nobody waits longer than this for the first word. */
const PATIENCE = 1500

type Reader = { by: 'nobody' } | { by: 'recording'; from: Recording } | { by: 'device'; voice: Voice | null }

/**
 * `ready` gives the recording, or nothing where it could not be had. `device` gives the
 * device's own voice, and is only asked once it is needed.
 */
export function recorded(
  ready: Promise<Recording | null>,
  device: () => Voice | null,
  patience = PATIENCE,
): Voice {
  const watchers = new Set<(event: VoiceEvent) => void>()
  let reader: Reader = { by: 'nobody' }
  let asked: { text: string; rate: number } | null = null
  // Whether the words asked for have begun, so that going on does not begin them again.
  let begun = false
  let held = false
  // Set when nobody listens any more. Whatever loads after that is not wanted.
  let over = false
  let cut = () => {}
  let unwatch = () => {}

  function tell(event: VoiceEvent) {
    for (const watcher of [...watchers]) watcher(event)
  }
  function toDevice() {
    const voice = device()
    reader = { by: 'device', voice }
    if (voice) unwatch = voice.watch(tell)
  }
  function begin() {
    if (!asked || held || reader.by === 'nobody') return
    begun = true
    const { text, rate } = asked
    if (reader.by === 'recording') {
      const take = reader.from.takes[text]
      if (take) {
        cut = reader.from.player.play(take, () => tell({ event: 'spoken' }))
        return
      }
      toDevice()
    }
    if (reader.by !== 'device') return
    if (reader.voice) reader.voice.speak(text, rate)
    else tell({ event: 'unavailable', why: 'device' })
  }
  function settle(recording: Recording | null) {
    clearTimeout(late)
    if (over || reader.by !== 'nobody') return
    if (recording) {
      reader = { by: 'recording', from: recording }
      recording.player.watch(() => tell({ event: 'interrupted' }))
    } else toDevice()
    begin()
  }
  const late = setTimeout(() => settle(null), patience)
  void ready.then(settle, () => settle(null))

  return {
    hears: false,
    get holds() {
      return reader.by !== 'device' || (reader.voice?.holds ?? true)
    },
    speak(text, rate) {
      cut()
      asked = { text, rate }
      held = false
      begun = false
      begin()
    },
    pause() {
      held = true
      if (reader.by === 'recording') reader.from.player.hold()
      else if (reader.by === 'device') reader.voice?.pause()
    },
    resume() {
      held = false
      if (reader.by === 'recording') reader.from.player.go()
      if (!begun) begin()
      else if (reader.by === 'device') reader.voice?.resume()
    },
    stop() {
      asked = null
      held = false
      cut()
      if (reader.by === 'device') reader.voice?.stop()
    },
    // The microphone belongs to the cooking page. A film only talks.
    listen() {},
    deafen() {},
    watch(watcher) {
      watchers.add(watcher)
      return () => {
        watchers.delete(watcher)
        if (watchers.size) return
        over = true
        clearTimeout(late)
        unwatch()
      }
    },
  }
}
