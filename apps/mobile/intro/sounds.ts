/**
 * The sound of the welcome: a recorded voice, and the kitchen round it. It is fetched while
 * the door is shown and is heard only after a press. The film never waits for it: without
 * the recording the device reads, without the kitchen there is only a voice, and without
 * either there are the captions, which are always there.
 */
import type { Voice } from '../voice/driver.ts'
import { type Recording, recorded, type Take } from '../voice/recorded.ts'
import { BED, cues } from './cues.ts'
import { openRoom, type Room } from './room.ts'
import type { Step } from './steps.ts'

type Clip = { readonly src: string; readonly takes: Readonly<Record<string, Take>> }
export type SoundLibrary = {
  /** By recipe language. Takes go by the words said in them. */
  readonly voices: Readonly<Record<string, Clip>>
  readonly kitchen: Clip
}
declare const __SOUNDS__: SoundLibrary
const library = typeof __SOUNDS__ === 'undefined' ? null : __SOUNDS__

/** Under the voice, and only just noticed when it is gone. */
const BED_LEVEL = 0.28
/** What phones play at. Sounds are turned to it once here, not each time they are heard. */
const RATE = 48000

export function sounds(language: string) {
  const words = library?.voices[language]
  const leaving = new AbortController()
  /** Reading a sound needs no press; only hearing it does. */
  async function load(clip: Clip | undefined): Promise<AudioBuffer | null> {
    if (!clip) return null
    try {
      const answer = await fetch(clip.src, { signal: leaving.signal, priority: 'low' })
      if (!answer.ok) return null
      return await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await answer.arrayBuffer())
    } catch {
      return null
    }
  }
  // Nothing until it is known: `null` then means that it could not be had.
  let speech: AudioBuffer | null | undefined
  let kitchen: AudioBuffer | null = null
  let room: Room | null = null
  const speechComes = load(words).then((sound) => {
    speech = sound
    return sound
  })
  function light() {
    const take = library?.kitchen.takes[BED]
    if (room && kitchen && take) room.bed(kitchen, take, BED_LEVEL)
  }
  void load(library?.kitchen).then((sound) => {
    kitchen = sound
    light()
  })
  return {
    /** At the press. Gives the voice that will read, or nothing where captions stand alone. */
    enter(device: () => Voice | null): Voice | null {
      if (!library) return device()
      try {
        room = openRoom()
      } catch {
        return device()
      }
      light()
      if (!words || speech === null) return device()
      const { started, player } = room
      const ready = Promise.all([speechComes, started]).then(
        ([sound]): Recording | null => sound && { takes: words.takes, player: player(sound) },
      )
      return recorded(ready, device)
    },
    show(step: Step, before: Step) {
      if (!room) return
      if (step.kind === 'held') return room.hold(step.by === 'away')
      if (before.kind === 'held') room.go()
      room.duck(step.kind === 'saying' && step.voice === 'spoken')
      if (!kitchen) return
      for (const { sound, after, level } of cues(step, before)) {
        const take = library?.kitchen.takes[sound]
        if (take) room.play(kitchen, take, level, after / 1000)
      }
    },
    /** Goes down with the picture. */
    fade: (ms: number) => room?.fade(ms / 1000),
    close() {
      leaving.abort()
      room?.close()
      room = null
    },
  }
}
