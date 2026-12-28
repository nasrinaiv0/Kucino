import { segmented } from '../shell/segments.ts'
import { button, el, pressed } from '../ui.ts'

/** A short row of answers, one of them chosen. A tap changes the app at once. */
export function pick<Value extends string>(
  name: string,
  options: readonly (readonly [value: Value, label: string])[],
  now: Value,
  choose: (value: Value) => void,
) {
  const row = el('div', 'segments')
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', name)
  for (const [value, label] of options) {
    const option = button(
      '',
      null,
      () => {
        choose(value)
        for (const other of row.querySelectorAll('button')) pressed(other, other === option)
      },
      label,
    )
    pressed(option, value === now)
    row.append(option)
  }
  return segmented(row)
}
