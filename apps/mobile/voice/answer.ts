/**
 * Answers a spoken question from the recipe and the timers, and from nothing else. There is no
 * language model here, so it cannot make up an amount, a time or a temperature. It never says
 * that food is cooked or safe: it reads out the recipe's own check.
 */
import { type Kind, lengthIn, named, type Question } from './ask.ts'
import type { Tongue } from './heard.ts'

export type Thing = { name: string; amount: string }
export type Clock = { name: string; ms: number; running: boolean }
/** What is true at the moment of asking, in the language the recipe is read in. */
export type Scene = {
  step: number
  steps: number
  title: string
  next: string | null
  /** What this step uses, and everything in the recipe. Amounts are for the whole recipe. */
  here: readonly Thing[]
  all: readonly Thing[]
  /** How long the recipe says this step takes, where it says so. */
  seconds: number | null
  clocks: readonly Clock[]
  /** Whether the device's clock was changed, so that no timer can be trusted. */
  unsure: boolean
  check: string
  allergens: readonly string[]
  tools: readonly string[]
}
export type Answer = {
  say: string
  /** A timer to start, in seconds. */
  start?: number
  /** Whether the next thing said may be only an ingredient's name. */
  more?: true
}
const MOST = 3

/** Kept here and not in the app's catalogue: these are spoken with the recipe, in its language.
 * The Filipino and Italian lines need a native check. */
const LINES = {
  en: {
    amount: (what: string) => `${what}, for the whole recipe.`,
    which: 'Which ingredient?',
    unknown: 'I cannot find that in this recipe.',
    needs: (what: string) => `This step uses ${what}.`,
    nothing: 'This step needs no new ingredients.',
    where: (n: number, of: number, title: string) => `Step ${n} of ${of}: ${title}.`,
    next: (title: string) => `Next: ${title}. Say “next” to go there.`,
    last: 'This is the last step.',
    left: (what: string, time: string) => `${what}: ${time} left.`,
    held: (what: string, time: string) => `${what}: paused with ${time} left.`,
    up: (what: string) => `Time is up for ${what}. Check the food.`,
    unsure: 'The clock on this device changed, so I cannot tell. Check the food.',
    takes: (time: string) => `The recipe says ${time} for this step. Say “start the timer” to begin.`,
    untimed: 'The recipe gives no time for this step.',
    started: (time: string) => `Timer started for ${time}.`,
    ask: 'Say how long, such as “start a timer for ten minutes”.',
    stop: 'I cannot stop a timer by voice. Use the buttons beside it.',
    done: (check: string) => `I cannot see your food. ${check}`,
    allergens: (what: string) => `The recipe lists: ${what}. Always read every label.`,
    none: 'The recipe lists no allergens. Always read every label.',
    tools: (what: string) => `You need: ${what}.`,
    help: 'Ask how much, how long, what you need, what is next, or whether it is cooked. I answer from this recipe only.',
  },
  fil: {
    amount: (what: string) => `${what}, para sa buong resipe.`,
    which: 'Aling sangkap?',
    unknown: 'Wala iyan sa resipeng ito.',
    needs: (what: string) => `Gamit sa hakbang na ito: ${what}.`,
    nothing: 'Walang bagong sangkap sa hakbang na ito.',
    where: (n: number, of: number, title: string) => `Hakbang ${n} sa ${of}: ${title}.`,
    next: (title: string) => `Susunod: ${title}. Sabihin ang “susunod” para pumunta roon.`,
    last: 'Ito na ang huling hakbang.',
    left: (what: string, time: string) => `${what}: ${time} pa.`,
    held: (what: string, time: string) => `${what}: nakahinto, ${time} pa ang natitira.`,
    up: (what: string) => `Tapos na ang oras ng ${what}. Suriin ang luto.`,
    unsure: 'Nagbago ang oras ng device, kaya hindi ko masabi. Suriin ang luto.',
    takes: (time: string) => `${time} ang sabi ng resipe sa hakbang na ito. Sabihin ang “simulan ang timer”.`,
    untimed: 'Walang nakasulat na oras sa hakbang na ito.',
    started: (time: string) => `Nagsimula na ang timer na ${time}.`,
    ask: 'Sabihin kung gaano katagal, tulad ng “simulan ang timer ng 10 minuto”.',
    stop: 'Hindi ko maihihinto ang timer gamit ang boses. Gamitin ang mga button sa tabi nito.',
    done: (check: string) => `Hindi ko nakikita ang niluluto mo. ${check}`,
    allergens: (what: string) => `Nakalista sa resipe: ${what}. Basahin palagi ang bawat label.`,
    none: 'Walang allergen na nakalista sa resipe. Basahin palagi ang bawat label.',
    tools: (what: string) => `Kailangan mo ng: ${what}.`,
    help: 'Itanong kung gaano karami, gaano katagal, ano ang kailangan, ano ang susunod, o kung luto na. Sa resipeng ito lang ako sumasagot.',
  },
  it: {
    amount: (what: string) => `${what}, per l’intera ricetta.`,
    which: 'Quale ingrediente?',
    unknown: 'Non lo trovo in questa ricetta.',
    needs: (what: string) => `In questo passaggio servono: ${what}.`,
    nothing: 'Questo passaggio non richiede altri ingredienti.',
    where: (n: number, of: number, title: string) => `Passaggio ${n} di ${of}: ${title}.`,
    next: (title: string) => `Dopo: ${title}. Di’ “avanti” per andarci.`,
    last: 'Questo è l’ultimo passaggio.',
    left: (what: string, time: string) => `${what}: mancano ${time}.`,
    held: (what: string, time: string) => `${what}: in pausa, mancano ${time}.`,
    up: (what: string) => `Tempo scaduto per ${what}. Controlla il cibo.`,
    unsure: 'L’orologio del dispositivo è cambiato, quindi non posso dirlo. Controlla il cibo.',
    takes: (time: string) =>
      `La ricetta indica ${time} per questo passaggio. Di’ “avvia il timer” per iniziare.`,
    untimed: 'La ricetta non indica un tempo per questo passaggio.',
    started: (time: string) => `Timer avviato: ${time}.`,
    ask: 'Di’ quanto, per esempio “avvia un timer di dieci minuti”.',
    stop: 'Non posso fermare un timer con la voce. Usa i pulsanti accanto.',
    done: (check: string) => `Non vedo il tuo piatto. ${check}`,
    allergens: (what: string) => `La ricetta segnala: ${what}. Leggi sempre ogni etichetta.`,
    none: 'La ricetta non segnala allergeni. Leggi sempre ogni etichetta.',
    tools: (what: string) => `Ti servono: ${what}.`,
    help: 'Chiedi quanto, per quanto tempo, cosa serve, cosa viene dopo o se è cotto. Rispondo solo da questa ricetta.',
  },
} satisfies Record<Tongue, unknown>

/** "1 hour and 5 minutes". Seconds are only said when there is less than a minute. */
export function spokenTime(seconds: number, tongue: Tongue) {
  const say = (count: number, unit: string) =>
    new Intl.NumberFormat(tongue, { style: 'unit', unit, unitDisplay: 'long' }).format(count)
  if (seconds < 60) return say(Math.max(1, Math.ceil(seconds)), 'second')
  const minutes = Math.ceil(seconds / 60)
  const hours = Math.floor(minutes / 60)
  return list(
    [hours ? say(hours, 'hour') : '', minutes % 60 ? say(minutes % 60, 'minute') : ''].filter(Boolean),
    tongue,
  )
}
const list = (parts: readonly string[], tongue: Tongue) => new Intl.ListFormat(tongue).format(parts)
const stated = ({ name, amount }: Thing) => `${name}: ${amount}`

/** What was asked, answered. `heard` is what was said after the question began. */
export function answer(
  { kind, heard }: Pick<Question, 'kind' | 'heard'>,
  tongue: Tongue,
  scene: Scene,
): Answer {
  const line = LINES[tongue]
  const plain: Record<Exclude<Kind, 'amount' | 'timer'>, () => string> = {
    needs: () => (scene.here.length ? line.needs(list(scene.here.map(stated), tongue)) : line.nothing),
    where: () => line.where(scene.step, scene.steps, scene.title),
    next: () => (scene.next ? line.next(scene.next) : line.last),
    time: () => clocks(tongue, scene),
    'stop timer': () => line.stop,
    done: () => line.done(scene.check),
    allergens: () => (scene.allergens.length ? line.allergens(list(scene.allergens, tongue)) : line.none),
    tools: () => line.tools(list(scene.tools, tongue)),
    help: () => line.help,
  }
  if (kind === 'amount') return amount(heard, tongue, scene)
  if (kind !== 'timer') return { say: plain[kind]() }
  const said = lengthIn(heard, tongue)
  const seconds = said ?? scene.seconds
  return seconds && seconds !== 'unclear'
    ? { say: line.started(spokenTime(seconds, tongue)), start: seconds }
    : { say: line.ask }
}
function amount(heard: readonly string[], tongue: Tongue, { here, all }: Scene): Answer {
  const line = LINES[tongue]
  const found = named(heard, all, tongue)
  if (found.length) return { say: line.amount(found.slice(0, MOST).map(stated).join('. ')), more: true }
  // A step that uses one ingredient leaves no doubt which one "how much" is about.
  const [only] = here
  if (heard.length <= 2 && here.length === 1 && only) return { say: line.amount(stated(only)), more: true }
  return { say: heard.length <= 2 ? line.which : line.unknown, more: true }
}
/** An ingredient named on its own, straight after another amount: "and the vinegar?" */
export function further(heard: readonly string[], tongue: Tongue, scene: Scene): Answer | null {
  return named(heard, scene.all, tongue).length ? amount(heard, tongue, scene) : null
}
function clocks(tongue: Tongue, scene: Scene) {
  const line = LINES[tongue]
  if (!scene.clocks.length)
    return scene.seconds ? line.takes(spokenTime(scene.seconds, tongue)) : line.untimed
  if (scene.unsure) return line.unsure
  return scene.clocks
    .map(({ name, ms, running }) => {
      if (ms <= 0) return line.up(name)
      const time = spokenTime(ms / 1000, tongue)
      return running ? line.left(name, time) : line.held(name, time)
    })
    .join(' ')
}
/** Something to try, using an ingredient of the step on the screen. */
export function example(tongue: Tongue, scene: Scene) {
  const name = (scene.here[0] ?? scene.all[0])?.name.toLocaleLowerCase(tongue)
  if (!name) return LINES[tongue].help
  return tongue === 'fil'
    ? `gaano karami ang ${name}?`
    : tongue === 'it'
      ? `quanto ${name}?`
      : `how much ${name}?`
}
