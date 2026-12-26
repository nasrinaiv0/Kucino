/**
 * Finds a spoken question about the recipe in what the phone heard. Like the commands, it only
 * compares words with short lists, on the device. Nothing heard is kept or sent anywhere.
 */
import { type Tongue, words } from './heard.ts'

const KINDS = [
  'amount',
  'needs',
  'where',
  'next',
  'time',
  'timer',
  'stop timer',
  'done',
  'allergens',
  'tools',
  'help',
] as const
export type Kind = (typeof KINDS)[number]
/** A question, the words it came in, and the word it ends on. */
export type Question = { kind: Kind; heard: string[]; end: number }

/** Written as they are heard: lower case, no accents, no apostrophes. The Filipino and Italian
 * lists were written by a non-native speaker and need a native check. */
const ASKED: Record<Tongue, Record<Kind, readonly string[]>> = {
  en: {
    amount: ['how much', 'how many'],
    needs: ['what do i need', 'what do we need', 'which ingredients', 'what ingredients', 'what goes in'],
    where: ['which step', 'what step', 'where am i', 'where are we', 'how many steps'],
    next: [
      'what s next',
      'whats next',
      'what is next',
      'what comes next',
      'what s the next',
      'what is the next',
      'what do i do next',
    ],
    time: [
      'how long',
      'how much time',
      'how much longer',
      'how many minutes',
      'how many hours',
      'time left',
      'time is left',
    ],
    timer: [
      'start the timer',
      'start a timer',
      'start timer',
      'set the timer',
      'set a timer',
      'set timer',
      'timer for',
    ],
    'stop timer': [
      'stop the timer',
      'stop timer',
      'pause the timer',
      'pause timer',
      'cancel the timer',
      'cancel timer',
    ],
    done: [
      'is it done',
      'is it cooked',
      'is it ready',
      'is it safe',
      'what temperature',
      'which temperature',
      'how hot',
      'when is it done',
      'when is it cooked',
      'how do i know',
    ],
    allergens: [
      'allergy',
      'allergies',
      'allergic',
      'allergen',
      'allergens',
      'does it have',
      'does this have',
      'does it contain',
      'does this contain',
    ],
    tools: ['what tools', 'which tools', 'what equipment', 'which pan', 'what pan', 'which pot', 'what pot'],
    help: ['what can i say', 'what can i ask', 'help me'],
  },
  fil: {
    amount: ['gaano karami', 'gaano karaming', 'gaano kadami', 'gaano kadaming', 'ilan', 'ilang'],
    needs: [
      'ano ang kailangan',
      'anong kailangan',
      'ano ang mga sangkap',
      'anong sangkap',
      'anong mga sangkap',
    ],
    where: ['anong hakbang', 'nasaan na', 'ilang hakbang', 'pang ilang hakbang'],
    next: ['ano ang susunod', 'ano na ang susunod', 'anong susunod', 'ano susunod'],
    time: ['gaano katagal', 'gaano pa katagal', 'ilang minuto', 'ilang oras', 'matagal pa ba'],
    timer: ['simulan ang timer', 'magsimula ng timer', 'mag timer', 'i timer', 'timer ng'],
    'stop timer': ['ihinto ang timer', 'hinto ang timer', 'itigil ang timer', 'i pause ang timer'],
    done: [
      'luto na ba',
      'tapos na ba',
      'ligtas na ba',
      'gaano kainit',
      'anong temperatura',
      'paano ko malalaman',
    ],
    allergens: ['allergy', 'allergic', 'allergen', 'bawal', 'may halo bang', 'mayroon bang'],
    tools: ['anong gamit', 'anong mga gamit', 'anong kagamitan', 'anong kawali', 'anong kaldero'],
    help: ['ano ang pwede kong', 'ano ang puwede kong', 'tulong'],
  },
  it: {
    amount: ['quanto', 'quanta', 'quanti', 'quante'],
    needs: ['cosa mi serve', 'cosa serve', 'di cosa ho bisogno', 'quali ingredienti', 'che ingredienti'],
    where: ['che passaggio', 'quale passaggio', 'a che punto', 'quanti passaggi'],
    next: ['cosa viene dopo', 'cosa c e dopo', 'cosa faccio dopo', 'qual e il prossimo'],
    time: ['quanto tempo', 'quanti minuti', 'quante ore', 'quanto manca', 'per quanto'],
    timer: [
      'avvia il timer',
      'avvia un timer',
      'fai partire il timer',
      'imposta un timer',
      'imposta il timer',
      'metti un timer',
      'timer di',
      'timer da',
    ],
    'stop timer': ['ferma il timer', 'metti in pausa il timer', 'annulla il timer'],
    done: [
      'e cotto',
      'e cotta',
      'e pronto',
      'e sicuro',
      'che temperatura',
      'quale temperatura',
      'come faccio a sapere',
    ],
    allergens: ['allergia', 'allergie', 'allergico', 'allergica', 'allergeni', 'contiene'],
    tools: ['che utensili', 'quali utensili', 'che padella', 'quale padella', 'che pentola', 'quale pentola'],
    help: ['cosa posso dire', 'cosa posso chiedere', 'aiuto'],
  },
}

/**
 * The newest question in what was heard. Where two begin together the longer one is meant:
 * "how much time" is about the clock and not about an ingredient.
 *
 * `after` skips a question already answered; one that has grown past it counts as new. A
 * question made only of words in `saying` is the app's own voice, and is left out.
 */
export function questionIn(text: string, tongue: Tongue, after = 0, saying = ''): Question | null {
  const heard = words(text)
  const own = new Set(words(saying))
  let best: { kind: Kind; start: number; end: number } | null = null
  for (const kind of KINDS) {
    for (const phrase of ASKED[tongue][kind]) {
      const parts = phrase.split(' ')
      if (parts.every((part) => own.has(part))) continue
      for (let start = heard.length - parts.length; start >= 0; start--) {
        if (!parts.every((part, i) => heard[start + i] === part)) continue
        const end = start + parts.length
        if (end > after && (!best || start > best.start || (start === best.start && end > best.end)))
          best = { kind, start, end }
        break
      }
    }
  }
  return best && { kind: best.kind, heard: heard.slice(best.start), end: heard.length }
}

const NUMBERS: Record<Tongue, Record<string, number>> = {
  en: {
    a: 1,
    an: 1,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    fifteen: 15,
    twenty: 20,
    thirty: 30,
    forty: 40,
    sixty: 60,
  },
  fil: {
    isang: 1,
    dalawang: 2,
    tatlong: 3,
    apat: 4,
    limang: 5,
    anim: 6,
    pitong: 7,
    walong: 8,
    siyam: 9,
    sampung: 10,
    labinlimang: 15,
    dalawampung: 20,
    tatlumpung: 30,
  },
  it: {
    un: 1,
    uno: 1,
    una: 1,
    due: 2,
    tre: 3,
    quattro: 4,
    cinque: 5,
    sei: 6,
    sette: 7,
    otto: 8,
    nove: 9,
    dieci: 10,
    quindici: 15,
    venti: 20,
    trenta: 30,
    quaranta: 40,
    sessanta: 60,
  },
}
const UNITS: readonly (readonly [RegExp, number])[] = [
  [/^(seconds?|secs?|segundo|secondi|secondo)$/, 1],
  [/^(minutes?|mins?|minuto|minuti)$/, 60],
  [/^(hours?|oras|ora|ore)$/, 3600],
]
const HALF_HOUR: Record<Tongue, string> = {
  en: 'half an hour',
  fil: 'kalahating oras',
  it: 'mezz ora',
}
/** The longest timer the guide accepts. */
const DAY = 86400

/**
 * The length of time somebody asked for, in seconds. Null where none was mentioned, and
 * 'unclear' where one was but could not be read for certain: then it is asked again.
 */
export function lengthIn(heard: readonly string[], tongue: Tongue): number | 'unclear' | null {
  const phrase = heard.join(' ')
  if (phrase.includes(HALF_HOUR[tongue])) return 1800
  if (/\b(half|kalahati|kalahating|mezzo|mezza|mezz)\b/.test(phrase)) return 'unclear'
  let total = 0
  let mentioned = heard.some((word) => /^\d+$/.test(word))
  for (const [i, word] of heard.entries()) {
    const unit = UNITS.find(([pattern]) => pattern.test(word))?.[1]
    if (!unit) continue
    mentioned = true
    // "apat na minuto": Filipino may put a small word between the number and its unit.
    const before = heard[i - 1] === 'na' ? heard[i - 2] : heard[i - 1]
    const count = /^\d{1,5}$/.test(before ?? '') ? Number(before) : NUMBERS[tongue][before ?? '']
    if (!count) return 'unclear'
    total += count * unit
  }
  if (!mentioned) return null
  return total > 0 && total <= DAY ? total : 'unclear'
}

/** Small words in names such as "oil for frying", which say nothing about which thing is meant. */
const SMALL = new Set(
  'and for the with of ang ng mga para pang sa na per con del della alla di da'.split(' '),
)

/** A word without the endings that change with number: "cloves" and "clove", "toyong" and "toyo". */
function stem(word: string, tongue: Tongue) {
  if (word.length < 4) return word
  if (tongue === 'it') return word.replace(/[aeio]$/, '')
  if (tongue === 'fil') return word.replace(/(?<=[aeiou])ng$/, '')
  return word
    .replace(/ves$/, 'f')
    .replace(/ies$/, 'y')
    .replace(/(?<=(?:ch|sh|s|x|o))es$/, '')
    .replace(/(?<=[^s])s$/, '')
}
/**
 * The things whose names best fit what was said. "sauce" fits soy sauce and fish sauce alike,
 * so both come back and nothing is guessed.
 */
export function named<T extends { name: string }>(
  heard: readonly string[],
  things: readonly T[],
  tongue: Tongue,
) {
  const said = new Set(heard.map((word) => stem(word, tongue)))
  let most = 0
  let found: T[] = []
  for (const thing of things) {
    const parts = words(thing.name).filter((part) => part.length > 2 && !SMALL.has(part))
    const hits = parts.filter((part) => said.has(stem(part, tongue))).length
    if (!hits || hits < most) continue
    if (hits > most) found = []
    most = hits
    found.push(thing)
  }
  return found
}
