import { ChevronDown, SlidersHorizontal } from 'lucide'
import { button, checking, el, icon, language, sheet, t } from '../ui.ts'

export type Group = {
  name: string
  options: { value: string; label: string }[]
  chosen: Set<string>
  /** Shown while nothing is chosen. */
  none?: string
  note?: string
}
type Options = {
  groups: Group[]
  /** Runs after every tap, so the page behind is already right. */
  changed: () => void
  /** Runs once the sheet has left the history. */
  closed?: () => void
  /** Words for the closing button, such as "Show 3 dishes". */
  results: (found: number) => string
}
/** Distinct values with their labels, in reading order. */
export function choices<Value extends string>(values: Value[], label: (value: Value) => string) {
  return [...new Set(values)]
    .map((value) => ({ value, label: label(value) }))
    .sort((a, b) => a.label.localeCompare(b.label, language))
}
function row({ name, options, chosen, none, note }: Group, changed: () => void) {
  const value = el('span', 'filter-value')
  const describe = () => {
    const picked = options.filter((option) => chosen.has(option.value)).map((option) => option.label)
    value.textContent = picked.join(', ') || (none ?? t('Any', 'Kahit ano', 'Qualsiasi'))
    value.classList.toggle('set', picked.length > 0)
  }
  const list = el('div', 'filter-options')
  for (const { value: key, label } of options) {
    const option = checking(label, chosen.has(key), (on) => {
      if (on) chosen.add(key)
      else chosen.delete(key)
      describe()
      changed()
    })
    option.append(label)
    list.append(option)
  }
  describe()
  const fold = el(
    'details',
    'filter-row',
    el('summary', '', el('span', '', name), value, icon(ChevronDown, 17)),
    note && el('p', 'quiet', note),
    list,
  )
  // Rows sharing a name close each other, so only one list shows at a time.
  fold.setAttribute('name', 'filter')
  return fold
}
/** One quiet button. Everything else waits in the sheet it opens. */
export function filterButton({ groups, changed, closed, results }: Options) {
  const name = t('Filters', 'Mga salaan', 'Filtri')
  const badge = el('span', 'badge')
  const found = el('span', '')
  found.setAttribute('aria-live', 'polite')
  const reset = t('Clear', 'Alisin', 'Azzera')
  const active = () => groups.reduce((sum, group) => sum + group.chosen.size, 0)
  const clear = button(
    'plain',
    t('Clear filters', 'Alisin ang mga salaan', 'Azzera filtri'),
    () => {
      for (const group of groups) group.chosen.clear()
      changed()
      fill()
    },
    reset,
  )
  const rows = el('div', 'filter-rows')
  const fill = () => rows.replaceChildren(...groups.map((group) => row(group, changed)))
  const open = () => {
    const panel = sheet(name, 'filters', () => {
      if (!closed) return
      // Closing steps back past the sheet's own history entry first.
      if (history.state?.sheet) window.addEventListener('popstate', closed, { once: true })
      else closed()
    })
    fill()
    const done = button('primary', null, panel.close, found)
    panel.body.append(rows, el('div', 'filter-done', clear, done))
  }
  const root = button('circle filter-button', name, open, icon(SlidersHorizontal, 19), badge)
  return {
    root,
    /** Called with the number shown after every change. */
    update(count: number) {
      const total = active()
      badge.textContent = total ? String(total) : ''
      root.setAttribute('aria-label', total ? `${name}, ${total}` : name)
      clear.classList.toggle('idle', !total)
      found.textContent = results(count)
    },
  }
}
