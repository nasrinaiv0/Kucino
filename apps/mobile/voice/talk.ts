/**
 * Follows what is heard and decides what it was: an order, a question, or neither. An order is
 * obeyed at once. A question waits until the person has stopped talking, because "how much"
 * comes in before "soy sauce" does.
 */
import { type Question, questionIn } from './ask.ts'
import { type Command, commandIn, grown, type Tongue, words } from './heard.ts'

export type Follows = {
  /** What the app is saying aloud at this moment, or nothing. */
  saying(): string
  obey(command: Command): void
  /** A question has begun, so the app should stop talking and listen. */
  attend(): void
  reply(question: Pick<Question, 'kind' | 'heard'>, said: string): void
  /** Whether these words, straight after an answer, name another ingredient. */
  further(heard: readonly string[]): boolean
}
/** A command said twice inside this time is taken for one. Speech arrives in growing pieces. */
const ONCE_MS = 2000
/** This much quiet ends a question. */
export const SETTLE_MS = 900
/** For this long after an answer, "and the vinegar?" is enough. */
const OPEN_MS = 8000

export function talk(tongue: Tongue, does: Follows) {
  let last: { text: string; end: number; command: Command | null; at: number } | null = null
  let settling = 0
  let pending = ''
  let open = 0

  const settle = (text: string, said: string, question: Pick<Question, 'kind' | 'heard'>) => {
    clearTimeout(settling)
    pending = said
    does.attend()
    settling = window.setTimeout(() => {
      pending = ''
      last = { text, end: words(text).length, command: null, at: Date.now() }
      open = Date.now() + OPEN_MS
      does.reply(question, said)
    }, SETTLE_MS)
  }
  return {
    hear(text: string) {
      const now = Date.now()
      const from = last && grown(last.text, text) ? last.end : 0
      const saying = does.saying()
      // A short breath starts a new phrase, so a question may come in two pieces.
      const whole = pending && !grown(pending, text) ? `${pending} ${text}` : text
      const question = questionIn(whole, tongue, whole === text ? from : 0, saying)
      if (question) return settle(text, question.heard.join(' '), question)
      const found = commandIn(text, tongue, from, saying)
      if (found) {
        if (last && last.command === found.command && now - last.at < ONCE_MS) return
        // While the app is talking, only a pause makes sense. Anything else is likelier its echo.
        if (saying && found.command !== 'pause') return
        last = { text, end: found.end, command: found.command, at: now }
        open = 0
        return does.obey(found.command)
      }
      const rest = words(text).slice(from)
      if (!saying && now < open && does.further(rest))
        settle(text, rest.join(' '), { kind: 'amount', heard: rest })
    },
    /** Forgets a question that was still being asked. */
    drop() {
      clearTimeout(settling)
      pending = ''
      open = 0
    },
  }
}
