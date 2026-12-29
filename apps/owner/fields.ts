import { Check, Minus, Plus } from '../mobile/icons.ts'
import { type Child, el, icon, round } from './dom.ts'

/** What is pressed or filled in: a switch, a stepper, a choice of a few, a field. */
let made = 0
const name = (what: string) => `${what}-${++made}`

/** A row that is on or off. The whole row is pressed. */
export function flip(title: string, about: string, change: (on: boolean) => void) {
  const label = el('span', 'row-name', title, about ? el('small', '', about) : null)
  const node = el('button', 'row flip', label, el('span', 'track', el('i')))
  node.type = 'button'
  node.setAttribute('role', 'switch')
  node.setAttribute('aria-label', title)
  const show = (on: boolean) => node.setAttribute('aria-checked', String(on))
  node.addEventListener('click', () => change(node.getAttribute('aria-checked') !== 'true'))
  return { node, show }
}
/** A number between two ends, with a button on either side and the number to type in between. */
export function stepper(title: string, least: number, most: number, change: (n: number) => void) {
  const field = el('input', 'step-value')
  field.type = 'text'
  field.inputMode = 'numeric'
  field.autocomplete = 'off'
  field.setAttribute('aria-label', title)
  let value = least
  const go = (n: number) => {
    const next = Math.min(most, Math.max(least, n))
    if (next !== value) change(next)
    else field.value = String(value)
  }
  const less = round(`Fewer: ${title}`, Minus, () => go(value - 1))
  const more = round(`More: ${title}`, Plus, () => go(value + 1))
  field.addEventListener('focus', () => field.select())
  field.addEventListener('change', () =>
    go(/^\d{1,4}$/.test(field.value.trim()) ? Number(field.value) : value),
  )
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') field.blur()
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    go(value + (event.key === 'ArrowUp' ? 1 : -1))
  })
  const node = el('div', 'stepper', less, field, more)
  const show = (n: number) => {
    value = n
    field.value = String(n)
    less.toggleAttribute('data-end', n <= least)
    more.toggleAttribute('data-end', n >= most)
  }
  return { node, show }
}
/** One of a few, side by side (`pills`) or under each other (`rows`). */
export function choice<K extends string>(
  title: string,
  options: readonly { key: K; name: string; mark?: Child }[],
  change: (key: K) => void,
  look: 'pills' | 'rows' = 'pills',
) {
  const node = el('div', look)
  node.setAttribute('role', 'radiogroup')
  node.setAttribute('aria-label', title)
  const group = name('choice')
  const inputs = options.map(({ key, name: text, mark }) => {
    const input = el('input', 'unseen')
    input.type = 'radio'
    input.name = group
    input.addEventListener('change', () => input.checked && change(key))
    const tick = look === 'rows' ? icon(Check, 18) : null
    tick?.classList.add('tick')
    node.append(el('label', '', input, el('span', '', mark, text, tick)))
    return { key, input }
  })
  const show = (now: K) => {
    for (const { key, input } of inputs) input.checked = key === now
  }
  return { node, show }
}
type Kind = 'email' | 'password' | 'text' | 'search' | 'date'
/** A field under its name. */
export function field(title: string, type: Kind, more: Partial<HTMLInputElement> = {}) {
  const input = el('input', 'field')
  Object.assign(input, more)
  input.type = type
  input.id = name('field')
  const label = el('label', 'field-name', title)
  label.htmlFor = input.id
  return { input, node: el('div', 'labelled', label, input) }
}
