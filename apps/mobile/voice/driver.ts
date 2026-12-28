/**
 * Speaking and listening, behind one shape. In the iPhone and Android apps the app itself
 * speaks and listens, with the system's on-device speech (apps/native). In a browser the
 * browser's own voice speaks and nothing listens: the page is not allowed the microphone.
 */
import { handler } from '../shell/native.ts'

export type VoiceEvent =
  | { event: 'spoken' }
  | { event: 'interrupted' }
  | { event: 'listening'; on: boolean }
  | { event: 'heard'; text: string }
  | { event: 'refused'; what: 'microphone' | 'speech' }
  | { event: 'unavailable'; why: 'language' | 'device' }
export type Order =
  | { do: 'speak'; text: string; language: string; rate: number }
  | { do: 'pause' | 'resume' | 'stop' | 'deafen' }
  | { do: 'listen'; language: string }
export type Voice = {
  /** Whether this device can listen for spoken commands. */
  readonly hears: boolean
  /** Whether a pause holds its place inside a sentence. Otherwise the sentence starts again. */
  readonly holds: boolean
  speak(text: string, rate: number): void
  pause(): void
  resume(): void
  stop(): void
  listen(): void
  deafen(): void
  /** Reports what happens, until the function it returns is called. */
  watch(report: (event: VoiceEvent) => void): () => void
}
export const SPEAK_LIMIT = 2000
export const HEARD_LIMIT = 80
const SIGNAL = 'kucino-voice'
const TAGS: Record<string, string> = { en: 'en-US', fil: 'fil-PH', it: 'it-IT' }

declare global {
  interface Window {
    /** The Android app's side of the voice bridge. */
    readonly KucinoVoice?: { post(order: string): void }
  }
}
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Reads one report from the app. Anything that is not exactly a report is dropped. */
export function report(detail: unknown): VoiceEvent | null {
  if (!isRecord(detail)) return null
  switch (detail.event) {
    case 'spoken':
      return { event: 'spoken' }
    case 'interrupted':
      return { event: 'interrupted' }
    case 'listening':
      return typeof detail.on === 'boolean' ? { event: 'listening', on: detail.on } : null
    case 'heard':
      return typeof detail.text === 'string' && detail.text.length <= HEARD_LIMIT * 4
        ? { event: 'heard', text: detail.text.slice(-HEARD_LIMIT) }
        : null
    case 'refused':
      return detail.what === 'microphone' || detail.what === 'speech'
        ? { event: 'refused', what: detail.what }
        : null
    case 'unavailable':
      return detail.why === 'language' || detail.why === 'device'
        ? { event: 'unavailable', why: detail.why }
        : null
    default:
      return null
  }
}
/** The system's name for a language, in the region the device is set to where that fits. */
export function tagFor(language: string, device = navigator.language) {
  return device.toLowerCase().startsWith(`${language}-`) ? device : (TAGS[language] ?? language)
}
function watching(report_: (event: VoiceEvent) => void) {
  const hear = (signal: Event) => {
    const event = signal instanceof CustomEvent ? report(signal.detail) : null
    if (event) report_(event)
  }
  window.addEventListener(SIGNAL, hear)
  return () => window.removeEventListener(SIGNAL, hear)
}
function native(send: (order: Order) => void, language: string): Voice {
  const tag = tagFor(language)
  return {
    hears: true,
    holds: true,
    speak: (text, rate) => send({ do: 'speak', text: text.slice(0, SPEAK_LIMIT), language: tag, rate }),
    pause: () => send({ do: 'pause' }),
    resume: () => send({ do: 'resume' }),
    stop: () => send({ do: 'stop' }),
    listen: () => send({ do: 'listen', language: tag }),
    deafen: () => send({ do: 'deafen' }),
    watch: watching,
  }
}
/** The browser's own voice. It only uses a voice that is on the device. */
function browser(language: string): Voice | null {
  const synth = window.speechSynthesis
  if (!synth) return null
  const pick = () =>
    synth
      .getVoices()
      .find((voice) => voice.localService && voice.lang.toLowerCase().split('-')[0] === language)
  if (!pick()) return null
  const watchers = new Set<(event: VoiceEvent) => void>()
  const tell = (event: VoiceEvent) => {
    for (const watcher of watchers) watcher(event)
  }
  let current: SpeechSynthesisUtterance | null = null
  const quiet = () => {
    // Dropped first, so the end of a line that was cut short is not taken for a line read.
    current = null
    synth.cancel()
  }
  return {
    hears: false,
    holds: false,
    speak(text, rate) {
      quiet()
      const line = new SpeechSynthesisUtterance(text.slice(0, SPEAK_LIMIT))
      const voice = pick()
      if (voice) line.voice = voice
      line.lang = tagFor(language)
      line.rate = rate
      line.onend = () => {
        if (current !== line) return
        current = null
        tell({ event: 'spoken' })
      }
      line.onerror = () => {
        if (current !== line) return
        current = null
        tell({ event: 'interrupted' })
      }
      current = line
      synth.speak(line)
    },
    // Browsers on Android do not hold a pause, so every browser starts the line again.
    pause: quiet,
    resume() {},
    stop: quiet,
    listen() {},
    deafen() {},
    watch(watcher) {
      watchers.add(watcher)
      return () => watchers.delete(watcher)
    },
  }
}
/** Whether this is one of the phone apps, the only places where anything listens. */
export const listens = () => !!handler('voice') || !!window.KucinoVoice
/** The voice for this device, or nothing where it cannot speak this language. */
export function voiceFor(language: string): Voice | null {
  const apple = handler('voice')
  if (apple) return native(apple, language)
  const android = window.KucinoVoice
  if (android) return native((order) => android.post(JSON.stringify(order)), language)
  return browser(language)
}
