import { ChevronDown, Spoons, X } from '../icons.ts'
import { button, el, icon, language, fill as put, sheet, t } from '../ui.ts'
import { type Group, row } from './filter-row.ts'

export type { Group }

type Options = {
  groups: Group[]
  /** Runs after every tap, so the page behind is already right. */
  changed: () => void
  /** Runs once choices rest: when the sheet has left the history, or a word is cleared on the page. */
  settled?: () => void
  /** Words for the closing button, such as "Show 3 dishes". */
  results: (found: number) => string
  /** A number of results on its own, such as "3 dishes". */
  counted: (found: number) => string
}
/** Distinct values with their labels: in reading order, or in the order given when that means something. */
export function choices<Value extends string>(
  values: readonly Value[],
  label: (value: Value) => string,
  sorted = true,
) {
  const options = [...new Set(values)].map((value) => ({ value, label: label(value) }))
  return sorted ? options.sort((a, b) => a.label.localeCompare(b.label, language)) : options
}
/** One quiet button. Everything else waits in the sheet it opens. */
export function filterButton({ groups, changed, settled, results, counted }: Options) {
  const name = t('Filters', 'Mga salaan', 'Filtri')
  // A choice nobody can see could never be cleared, so one that is not on offer is dropped.
  for (const { chosen, options } of groups)
    for (const value of [...chosen])
      if (!options.some((option) => option.value === value)) chosen.delete(value)
  const badge = el('span', 'badge')
  const found = el('span', '')
  found.setAttribute('aria-live', 'polite')
  const active = () => groups.reduce((sum, group) => sum + group.chosen.size, 0)
  const clearAll = () => {
    for (const group of groups) group.chosen.clear()
    changed()
  }
  const clear = button(
    'plain',
    t('Clear filters', 'Alisin ang mga salaan', 'Azzera filtri'),
    () => {
      clearAll()
      fill()
    },
    t('Clear', 'Alisin', 'Azzera'),
  )
  const rows = el('div', 'filter-rows')
  const drawn = (group: Group) => row(group, changed, counted)
  const fill = () => {
    const rare = groups.filter((group) => group.rare)
    const all = !rare.length || rare.some((group) => group.chosen.size)
    if (all) return rows.replaceChildren(...groups.map(drawn))
    const more = button(
      'plain filter-more',
      null,
      () => {
        const shown = rare.map(drawn)
        more.replaceWith(...shown)
        // The button is gone, so the keyboard goes on with the first row it brought.
        shown[0]?.querySelector('summary')?.focus()
      },
      t('More', 'Iba pa', 'Altro'),
      icon(ChevronDown, 17),
    )
    rows.replaceChildren(...groups.filter((group) => !group.rare).map(drawn), more)
  }
  const open = () => {
    const panel = sheet(name, 'filters', () => {
      if (!settled) return
      // Closing steps back past the sheet's own history entry first.
      if (history.state?.sheet) window.addEventListener('popstate', settled, { once: true })
      else settled()
    })
    fill()
    const done = button('primary', null, panel.close, found)
    panel.body.append(rows, el('div', 'filter-done', clear, done))
  }
  const root = button('circle filter-button', name, open, icon(Spoons, 22), badge)
  root.hidden = !groups.length
  // What is narrowing the page, as plain words on one line. Each one leaves when it is pressed.
  const words = el('ul', 'chosen')
  words.setAttribute('aria-label', t('Filters in use', 'Mga salaang gamit', 'Filtri attivi'))
  const heard = el('p', 'sr')
  heard.setAttribute('role', 'status')
  const drop = (act: () => void) => () => {
    act()
    settled?.()
    // The word pressed is gone, so the keyboard moves to the next one, or back to the button.
    ;(words.querySelector('button') ?? root).focus({ preventScroll: true })
  }
  const all = button('all', null, drop(clearAll), t('Clear all', 'Alisin lahat', 'Azzera tutto'))
  const summary = el('div', 'chosen-row', words, all, heard)
  let said: string | null = null
  const summarise = () => {
    // Redrawn only when the words change, so a refresh behind does not take the keyboard's place.
    const now = groups.map((group) => [...group.chosen].join()).join('|')
    if (now === said) return
    said = now
    const items = groups.flatMap((group) =>
      group.options
        .filter((option) => group.chosen.has(option.value))
        .map((option) => {
          const word = group.word?.(option.label) ?? option.label
          const leave = drop(() => {
            group.chosen.delete(option.value)
            changed()
          })
          const label = put(t('Remove {word}', 'Alisin: {word}', 'Togli {word}'), { word })
          return button('', label, leave, word, icon(X, 11))
        }),
    )
    words.replaceChildren(...items.map((item) => el('li', '', item)))
    // The row itself stays, empty, because it also speaks the number of results.
    words.hidden = !items.length
    // One word clears itself. Only several need a way to go together.
    all.hidden = items.length < 2
  }
  return {
    root,
    summary,
    /** For a page's own way out of an empty list: everything goes, and the address follows. */
    clear() {
      clearAll()
      settled?.()
    },
    /** Called with the number shown after every change. */
    update(count: number) {
      const total = active()
      badge.textContent = total ? String(total) : ''
      root.setAttribute('aria-label', total ? `${name}, ${total}` : name)
      clear.classList.toggle('idle', !total)
      found.textContent = results(count)
      // Written only when it changes, so the same number is not read out twice.
      if (heard.textContent !== counted(count)) heard.textContent = counted(count)
      summarise()
    },
  }
}
