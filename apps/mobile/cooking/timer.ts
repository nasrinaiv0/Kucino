/** The timer tool of the cooking guide: the time the recipe gives, or one the cook sets. */
import { Clock, Timer } from '../icons.ts'
import { stepper } from '../shell/stepper.ts'
import { tool } from '../shell/tool.ts'
import { button, el, fill, t, writing } from '../ui.ts'

const MINUTE = 60
const LEAST = 10
const MOST = 86_400
const FIRST = 5 * MINUTE

export function duration(ms: number) {
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
/** A timer that ended says to look, never that the food is done. */
export const timeUp = () =>
  t('Time’s up. Check the food.', 'Tapos na. Suriin ang luto.', 'Tempo scaduto. Controlla il cibo.')
/** "5 min", or "1:30" when it is not a whole number of minutes. */
const length = (seconds: number) =>
  seconds % MINUTE
    ? duration(seconds * 1000)
    : fill(t('{n} min', '{n} min', '{n} min'), {
        n: new Intl.NumberFormat(writing).format(seconds / MINUTE),
      })
/** Reads "5" and "5 min" as minutes, and "1:30" as a minute and a half. */
export function readTime(text: string) {
  const [, minutes = '', seconds = '0'] = /^\s*(\d+(?:[.,]\d+)?)(?::(\d{1,2}))?/.exec(text) ?? []
  const value = Number(minutes.replace(',', '.')) * MINUTE + Number(seconds)
  return minutes && Number.isFinite(value) ? Math.round(value) : null
}

/**
 * Up to two tools and the row they open. The recipe's own time starts with one tap. Any other
 * is set in a row that stays shut until it is asked for.
 */
export function timerTools(suggested: number | null | undefined, begin: (seconds: number) => void) {
  let seconds = suggested ?? FIRST
  const set = stepper({
    label: t('Minutes', 'Minuto', 'Minuti'),
    value: seconds,
    least: LEAST,
    most: MOST,
    step: MINUTE,
    show: length,
    read: readTime,
    change: (value) => {
      seconds = value
    },
  })
  const row = el(
    'div',
    'timer-set',
    set.root,
    button(
      'small-action start',
      t('Start timer', 'Simulan ang timer', 'Avvia timer'),
      () => begin(seconds),
      t('Start', 'Simulan', 'Inizia'),
    ),
  )
  row.hidden = true
  const other = tool(Clock, t('Timer', 'Timer', 'Timer'), () => {
    row.hidden = !row.hidden
    other.setAttribute('aria-expanded', String(!row.hidden))
  })
  other.setAttribute('aria-expanded', 'false')
  const quick = suggested ? tool(Timer, length(suggested), () => begin(suggested)) : null
  quick?.classList.add('ready')
  if (quick && suggested)
    quick.setAttribute(
      'aria-label',
      fill(t('Start timer: {time}', 'Simulan ang timer: {time}', 'Avvia timer: {time}'), {
        time: length(suggested),
      }),
    )
  return { tools: quick ? [quick, other] : [other], row }
}
