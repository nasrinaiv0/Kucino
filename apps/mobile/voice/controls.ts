/**
 * The voice of the cooking guide: one button that reads the step, pauses and continues, and,
 * in the phone apps, a second for talking with Kucino. It then goes on listening from step to
 * step, obeys a few words and answers questions about the recipe aloud and on the screen.
 * Listening is off until someone turns it on, and is never remembered between visits.
 */
import { Microphone, Pause, Play, Speaker } from '../icons.ts'
import { retool, tool } from '../shell/tool.ts'
import { button, el, fill, language, pressed, t, writing } from '../ui.ts'
import { answer, example, further, type Scene } from './answer.ts'
import { type Voice, type VoiceEvent, voiceFor } from './driver.ts'
import { type Command, sayable } from './heard.ts'
import { narrator, type Telling } from './narrator.ts'
import { type Follows, talk } from './talk.ts'
import { listeningTold, mustTell, talkName, told } from './told.ts'

export type StepMoves = {
  /** Goes on a step, or says why not. Never finishes the recipe. */
  next(): void
  back(): void
  /** What a question can be answered from, as it is at this moment. */
  scene(): Scene
  /** Starts a timer, and reports only once it is saved. */
  timer(seconds: number, started: () => void): void
}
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
  // Whether a question cut into the reading, which then goes on after the answer.
  let cut = false

  const read = tool(Speaker, '', () => press())
  const speed = button('plain speed', null, () => teller.faster())
  const ears = tool(Microphone, talkName(), () => hear(!listening))
  ears.setAttribute('aria-label', t('Talk to Kucino', 'Kausapin si Kucino', 'Parla con Kucino'))
  const note = el('p', 'voice-note')
  note.setAttribute('role', 'status')
  const root = el('div', 'voice', read, ...(voice.hears ? [ears] : []), speed)
  pressed(ears, false)

  const draw = ({ state, line, rate, aside }: Telling) => {
    // One word for the eye. The name says what is paused, since a timer can be paused too.
    const [glyph, word, name] =
      state === 'speaking'
        ? [Pause, t('Pause', 'Ihinto', 'Pausa'), t('Pause reading', 'Ihinto ang pagbasa', 'Pausa lettura')]
        : state === 'paused'
          ? [
              Play,
              t('Continue', 'Ituloy', 'Continua'),
              t('Continue reading', 'Ituloy ang pagbasa', 'Continua lettura'),
            ]
          : [
              Speaker,
              t('Listen', 'Pakinggan', 'Ascolta'),
              t('Listen to this step', 'Pakinggan ang hakbang', 'Ascolta il passaggio'),
            ]
    retool(read, glyph, word)
    read.setAttribute('aria-label', name)
    speed.hidden = state === 'idle'
    speed.textContent = speedText(rate)
    speed.setAttribute(
      'aria-label',
      fill(t('Reading speed {speed}', 'Bilis ng pagbasa {speed}', 'Velocità di lettura {speed}'), {
        speed: speedText(rate),
      }),
    )
    // The line being read is marked, so the words can be followed with the sound off.
    for (const [i, node] of lines.entries())
      node.classList.toggle('saying', state !== 'idle' && !aside && i === line)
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
  /** Android's question for the microphone gives no reason, so Kucino gives it first and waits for a tap. */
  function explain() {
    const leave = () => {
      note.replaceChildren()
      ears.focus({ preventScroll: true })
    }
    const go = button('secondary', null, () => {
      told()
      leave()
      hear(true)
    })
    go.textContent = t('Continue', 'Ituloy', 'Continua')
    const stay = button('plain', null, leave)
    stay.textContent = t('Not now', 'Hindi muna', 'Non ora')
    note.replaceChildren(el('span', 'voice-said', listeningTold()), el('span', 'voice-asks', go, stay))
    go.focus({ preventScroll: true })
  }
  function hear(on: boolean) {
    if (on && mustTell()) return explain()
    if (on) {
      asked = true
      voice?.listen()
    } else if (asked) voice?.deafen()
  }
  // The words to say are in the language the recipe is read in, whatever the app is set to.
  const hint = () =>
    fill(
      t(
        'Listening. Say “{word}” or ask “{question}”',
        'Nakikinig. Sabihin ang “{word}” o itanong ang “{question}”',
        'In ascolto. Di’ “{word}” o chiedi “{question}”',
      ),
      {
        question: moves ? example(language, moves.scene()) : '',
        word: sayable(language)[0] ?? '',
      },
    )
  const rest = () => note.replaceChildren(listening && moves ? hint() : '')
  const obey = (command: Command) => {
    if (command === 'pause') teller.pause()
    else if (command === 'continue') press()
    else if (command === 'repeat') teller.read(texts())
    else if (command === 'next') moves?.next()
    else moves?.back()
  }
  const reply: Follows['reply'] = (question, said) => {
    if (!moves) return
    const { say, start } = answer(question, language, moves.scene())
    const tell = () => {
      // What was understood is shown too, so a word heard wrongly is easy to see.
      note.replaceChildren(el('span', 'voice-heard', `“${said}”`), el('span', 'voice-said', say))
      teller.aside(say, cut)
      cut = false
    }
    if (start) moves.timer(start, tell)
    else tell()
  }
  const ear = talk(language, {
    saying: () => (teller.talking ? teller.words : ''),
    obey,
    attend() {
      if (!teller.talking) return
      cut = teller.goesOn
      teller.pause()
    },
    reply,
    further: (words) => !!moves && further(words, language, moves.scene()) !== null,
  })
  const unwatch = voice.watch((event: VoiceEvent) => {
    if (event.event === 'heard') return ear.hear(event.text)
    if (event.event === 'listening') {
      listening = event.on
      pressed(ears, listening)
      if (!listening) ear.drop()
      return rest()
    }
    if (event.event === 'refused' || event.event === 'unavailable') {
      listening = false
      pressed(ears, false)
      note.textContent =
        event.event === 'refused'
          ? t(
              'Turn on the microphone in your device settings.',
              'Buksan ang mikropono sa settings ng device mo.',
              'Attiva il microfono nelle impostazioni del dispositivo.',
            )
          : event.why === 'language'
            ? t(
                'Talking does not work in this language yet.',
                'Hindi pa gumagana ang pakikipag-usap sa wikang ito.',
                'Parlare non funziona ancora in questa lingua.',
              )
            : t(
                'This device cannot listen privately, so talking is off.',
                'Hindi makapakinig nang pribado ang device, kaya naka-off ang pakikipag-usap.',
                'Questo dispositivo non può ascoltare in privato, quindi la voce è spenta.',
              )
    }
  })
  draw(teller.telling)
  return {
    /** What was heard and answered. It belongs above the buttons of the step. */
    note,
    /** The controls for a step. Safe to call each time the step is drawn again. */
    step(id: string, shown: HTMLElement[], does: StepMoves) {
      const fresh = id !== step
      step = id
      lines = shown
      moves = does
      if (fresh) {
        const { state } = teller.telling
        ear.drop()
        cut = false
        rest()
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
      ear.drop()
      cut = false
      teller.stop()
    },
    dispose() {
      hear(false)
      ear.drop()
      unwatch()
      teller.dispose()
    },
  }
}
