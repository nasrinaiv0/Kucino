/**
 * The voice controls of the cooking guide: one button that reads the step, pauses and
 * continues, and, in the phone apps, a second that lets a person say those words instead.
 * Listening is off until someone turns it on, and is never remembered between visits.
 */
import { Microphone, Pause, Play, Speaker } from '../icons.ts'
import { action, button, el, fill, icon, language, pressed, t, writing } from '../ui.ts'
import { type Voice, type VoiceEvent, voiceFor } from './driver.ts'
import { type Command, commandIn, grown, sayable } from './heard.ts'
import { narrator, type Telling } from './narrator.ts'

export type StepMoves = {
  /** Goes on a step, or says why not. Never finishes the recipe. */
  next(): void
  back(): void
}
/** A command said twice inside this time is taken for one. Speech arrives in growing pieces. */
const ONCE_MS = 2000
const speedText = (rate: number) =>
  `${new Intl.NumberFormat(writing, { maximumFractionDigits: 2 }).format(rate)}×`

export function cookVoice(voice: Voice | null = voiceFor(language)) {
  if (!voice) return null
  let step = ''
  let lines: HTMLElement[] = []
  let moves: StepMoves | null = null
  let reads = false
  let listening = false
  // Whether listening was ever asked for, so that leaving has something to switch off.
  let asked = false
  let last: { text: string; end: number; command: Command; at: number } | null = null

  const read = action('', Speaker, () => press(), 'small-action')
  const speed = button('small-action speed', null, () => teller.faster())
  const ears = action(
    t('Voice commands', 'Utos sa boses', 'Comandi vocali'),
    Microphone,
    () => hear(!listening),
    'small-action',
  )
  const note = el('p', 'voice-note')
  note.setAttribute('role', 'status')
  const root = el('div', 'voice', read, speed, ...(voice.hears ? [ears] : []), note)
  pressed(ears, false)

  const draw = ({ state, line, rate }: Telling) => {
    const [glyph, label] =
      state === 'speaking'
        ? [Pause, t('Pause reading', 'Ihinto ang pagbasa', 'Pausa lettura')]
        : state === 'paused'
          ? [Play, t('Continue reading', 'Ituloy ang pagbasa', 'Continua lettura')]
          : [Speaker, t('Read aloud', 'Basahin', 'Ascolta')]
    read.replaceChildren(icon(glyph), label)
    speed.hidden = state === 'idle'
    speed.textContent = speedText(rate)
    speed.setAttribute(
      'aria-label',
      fill(t('Reading speed {speed}', 'Bilis ng pagbasa {speed}', 'Velocità di lettura {speed}'), {
        speed: speedText(rate),
      }),
    )
    // The line being read is marked, so the words can be followed with the sound off.
    for (const [i, node] of lines.entries()) node.classList.toggle('saying', state !== 'idle' && i === line)
  }
  const teller = narrator(voice, draw)
  const texts = () => lines.map((line) => line.textContent ?? '')
  function press() {
    const { state } = teller.telling
    if (state === 'speaking') return teller.pause()
    if (state === 'paused') return teller.resume()
    reads = true
    teller.read(texts())
  }
  function hear(on: boolean) {
    if (on) {
      asked = true
      voice?.listen()
    } else if (asked) voice?.deafen()
  }
  // The words to say are in the language the recipe is read in, whatever the app is set to.
  const hint = () =>
    fill(t('Listening. Say {words}.', 'Nakikinig. Sabihin ang {words}.', 'In ascolto. Di’ {words}.'), {
      words: new Intl.ListFormat(writing, { type: 'disjunction' }).format(
        sayable(language).map((word) => `“${word}”`),
      ),
    })
  const obey = (command: Command) => {
    if (command === 'pause') teller.pause()
    else if (command === 'continue') press()
    else if (command === 'repeat') teller.read(texts())
    else if (command === 'next') moves?.next()
    else moves?.back()
  }
  function heard(text: string) {
    const now = Date.now()
    const same = last && grown(last.text, text)
    const saying = teller.telling.state === 'speaking' ? (texts()[teller.telling.line] ?? '') : ''
    const found = commandIn(text, language, same && last ? last.end : 0, saying)
    if (!found) return
    if (last && last.command === found.command && now - last.at < ONCE_MS) return
    // While the app is reading, only a pause makes sense. Anything else is likelier its echo.
    if (teller.telling.state === 'speaking' && found.command !== 'pause') return
    last = { text, end: found.end, command: found.command, at: now }
    obey(found.command)
  }
  const unwatch = voice.watch((event: VoiceEvent) => {
    if (event.event === 'heard') return heard(event.text)
    if (event.event === 'listening') {
      listening = event.on
      pressed(ears, listening)
      note.textContent = listening ? hint() : ''
      return
    }
    if (event.event === 'refused' || event.event === 'unavailable') {
      listening = false
      pressed(ears, false)
      note.textContent =
        event.event === 'refused'
          ? t(
              'Kucino is not allowed to listen. You can allow it in the device settings. The buttons work as before.',
              'Hindi pinapayagang makinig ang Kucino. Mapapayagan ito sa settings ng device. Gumagana pa rin ang mga button.',
              'Kucino non ha il permesso di ascoltare. Puoi darlo nelle impostazioni del dispositivo. I pulsanti funzionano come prima.',
            )
          : event.why === 'language'
            ? t(
                'This device cannot listen in this language. The buttons work as before.',
                'Hindi makapakinig ang device sa wikang ito. Gumagana pa rin ang mga button.',
                'Questo dispositivo non può ascoltare in questa lingua. I pulsanti funzionano come prima.',
              )
            : t(
                'This device cannot listen without sending your voice away, so Kucino does not listen. The buttons work as before.',
                'Hindi makapakinig ang device nang hindi ipinapadala ang boses mo, kaya hindi nakikinig ang Kucino. Gumagana pa rin ang mga button.',
                'Questo dispositivo non può ascoltare senza inviare la tua voce altrove, quindi Kucino non ascolta. I pulsanti funzionano come prima.',
              )
    }
  })
  draw(teller.telling)
  return {
    /** The controls for a step. Safe to call each time the step is drawn again. */
    step(id: string, shown: HTMLElement[], does: StepMoves) {
      const fresh = id !== step
      step = id
      lines = shown
      moves = does
      if (fresh) {
        const { state } = teller.telling
        // A new step is read by itself once reading was asked for. A pause stays a pause.
        if (state === 'paused') teller.hold(texts())
        else if (reads) teller.read(texts())
      }
      draw(teller.telling)
      return root
    },
    /** A screen that is not a step. Nothing is read there. */
    rest() {
      step = ''
      lines = []
      moves = null
      teller.stop()
    },
    dispose() {
      hear(false)
      unwatch()
      teller.dispose()
    },
  }
}
