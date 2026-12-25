import { Minus, Plus } from '../icons.ts'
import { button, el, fill, icon, t } from '../ui.ts'

type Options = {
  /** Names the number for screen readers: "Adults", "Budget". */
  label: string
  value: number
  least: number
  most: number
  step: number
  show: (value: number) => string
  /** Lets the number be typed as well. Returns nothing for text that is not a number. */
  read?: (text: string) => number | null
  change: (value: number) => void
}
/** A number with a button either side. A press goes to the next round amount, whatever was typed. */
export function stepper({ label, least, most, step, show, read, change, ...start }: Options) {
  let value = start.value
  const typed = read ? el('input', 'step-value') : null
  const shown = typed ?? el('output', 'step-value')
  shown.setAttribute('aria-label', label)
  const less = button(
    'circle',
    fill(t('Less: {label}', 'Bawasan: {label}', 'Meno: {label}'), { label }),
    () => set((Math.ceil(value / step) - 1) * step),
    icon(Minus, 18),
  )
  const more = button(
    'circle',
    fill(t('More: {label}', 'Dagdagan: {label}', 'Più: {label}'), { label }),
    () => set((Math.floor(value / step) + 1) * step),
    icon(Plus, 18),
  )
  function paint() {
    shown.value = show(value)
    less.disabled = value <= least
    more.disabled = value >= most
  }
  function set(next: number) {
    const kept = Math.min(most, Math.max(least, next))
    if (kept !== value) {
      value = kept
      change(value)
    }
    paint()
  }
  if (typed && read) {
    typed.inputMode = 'decimal'
    typed.autocomplete = 'off'
    typed.enterKeyHint = 'done'
    typed.addEventListener('focus', () => typed.select())
    typed.addEventListener('change', () => set(read(typed.value) ?? value))
    typed.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') typed.blur()
    })
  }
  paint()
  return {
    root: el('div', 'stepper step', less, shown, more),
    /** Moves the limits when another number changes what is allowed here. */
    bound(lowest: number) {
      least = lowest
      set(value)
    },
  }
}
