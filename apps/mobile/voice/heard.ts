/**
 * Finds a spoken command in what the phone heard. The phone turns speech into words on the
 * device and passes the words here; this file only compares them with short lists. Nothing
 * heard is kept or sent anywhere.
 */
export type Command = 'pause' | 'continue' | 'next' | 'back' | 'repeat'
export type Tongue = 'en' | 'fil' | 'it'

/** Filipino and Italian lists were written by a non-native speaker and need a native check. */
const WORDS: Record<Tongue, Record<Command, readonly string[]>> = {
  en: {
    pause: ['pause', 'stop', 'wait', 'hold on'],
    continue: ['continue', 'resume', 'go on', 'carry on', 'keep going'],
    next: ['next', 'next step'],
    back: ['back', 'go back', 'previous'],
    repeat: ['repeat', 'again', 'say that again'],
  },
  fil: {
    pause: ['hinto', 'huminto', 'teka', 'sandali', 'pause', 'stop'],
    continue: ['tuloy', 'ituloy', 'magpatuloy', 'continue'],
    next: ['susunod', 'next'],
    back: ['bumalik', 'balik', 'nakaraan', 'back'],
    repeat: ['ulitin', 'ulit', 'paki ulit'],
  },
  it: {
    pause: ['pausa', 'ferma', 'fermati', 'aspetta', 'stop'],
    continue: ['continua', 'riprendi', 'prosegui'],
    next: ['avanti', 'prossimo', 'successivo'],
    back: ['indietro', 'precedente'],
    repeat: ['ripeti', 'di nuovo', 'ancora'],
  },
}
const ORDER: readonly Command[] = ['pause', 'continue', 'next', 'back', 'repeat']
/** One word for each command, to tell people what they can say. */
export const sayable = (tongue: Tongue) =>
  (['pause', 'continue', 'repeat', 'next', 'back'] as const).flatMap(
    (command) => WORDS[tongue][command][0] ?? [],
  )

/** Lower case, no accents, no punctuation, one space between words. */
export function words(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
}
export type Found = { command: Command; end: number }

/**
 * The newest command in what was heard, and the word it ends on.
 *
 * `after` skips words that were already acted on, so a sentence that is still growing
 * ("next", "next step", "next step please") gives its command once. `saying` is the line the
 * app is reading aloud: a command made only of words in that line is taken for the app's own
 * voice coming back through the microphone, and is left out.
 */
export function commandIn(text: string, tongue: Tongue, after = 0, saying = ''): Found | null {
  const heard = words(text)
  const own = new Set(words(saying))
  let best: (Found & { length: number }) | null = null
  for (const command of ORDER) {
    for (const phrase of WORDS[tongue][command]) {
      const parts = phrase.split(' ')
      if (parts.every((part) => own.has(part))) continue
      for (let start = heard.length - parts.length; start >= 0; start--) {
        if (!parts.every((part, i) => heard[start + i] === part)) continue
        // A phrase that begins inside words already acted on is that same command, grown.
        if (start < after) break
        const end = start + parts.length
        if (!best || end > best.end || (end === best.end && parts.length > best.length))
          best = { command, end, length: parts.length }
        break
      }
    }
  }
  return best && { command: best.command, end: best.end }
}
/** Whether one piece of hearing is the same sentence as the last, grown longer. */
export function grown(before: string, now: string) {
  const old = words(before)
  const next = words(now)
  return old.length > 0 && old.length <= next.length && old.every((word, i) => next[i] === word)
}
