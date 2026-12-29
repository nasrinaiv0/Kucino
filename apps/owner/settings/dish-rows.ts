import { Check, ChevronDown, Plus, X } from '../../mobile/icons.ts'
import { moved, without } from '../changes.ts'
import { button, el, icon, round } from '../dom.ts'
import type { Dish } from '../reads.ts'

type Hands = { nameOf: (id: string) => string; ordered: boolean; put: (ids: readonly string[]) => void }

/** The dishes of a list, each with its way out, and in a list with an order also up and down. */
export function chosenRows(ids: readonly string[], { nameOf, ordered, put }: Hands) {
  const list = el(ordered ? 'ol' : 'ul', 'list')
  const act = (id: string, next: readonly string[], what: string) => {
    put(next)
    // The list was drawn anew: the same button of the same dish, or the next dish's.
    const parent = document.querySelector('.chosen')
    const same = parent?.querySelector<HTMLElement>(
      `[data-dish="${id}"] [data-act="${what}"]:not([data-end])`,
    )
    const other = parent?.querySelector<HTMLElement>(`[data-dish="${id}"] button, li button`)
    ;(same ?? other)?.focus({ preventScroll: true })
  }
  for (const [at, id] of ids.entries()) {
    const name = nameOf(id)
    const tool = (label: string, glyph: string, what: string, next: () => readonly string[]) => {
      const one = round(`${label}: ${name}`, glyph, () => act(id, next(), what))
      one.dataset.act = what
      return one
    }
    const up = tool('Earlier', ChevronDown, 'up', () => moved(ids, id, -1))
    up.classList.add('turned')
    const down = tool('Later', ChevronDown, 'down', () => moved(ids, id, 1))
    up.toggleAttribute('data-end', at === 0)
    down.toggleAttribute('data-end', at === ids.length - 1)
    const row = el(
      'li',
      'row',
      ordered && el('span', 'place', String(at + 1)),
      el('span', 'row-name', name),
      ordered && up,
      ordered && down,
      tool('Take out', X, 'out', () => without(ids, id)),
    )
    row.dataset.dish = id
    list.append(row)
  }
  return list
}
/** A dish of the menu: pressed, it is in the list; pressed again, it is out. */
export function foundRow({ name }: Dish, on: boolean, press: () => void) {
  const row = button('row', press, el('span', 'row-name', name), icon(on ? Check : Plus, 20))
  row.setAttribute('aria-pressed', String(on))
  return row
}
