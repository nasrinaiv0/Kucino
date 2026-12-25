import { ChevronDown } from '../icons.ts'
import { checking, el, fill, icon, motion, t, writing } from '../ui.ts'

export type Group = {
  name: string
  options: { value: string; label: string }[]
  chosen: Set<string>
  /** Shown while nothing is chosen. */
  none?: string
  /** Waits behind "More" until it is asked for, or until something in it is chosen. */
  rare?: boolean
  /** Said above the choices. */
  note?: string | undefined
  /** Said under the choices, about what cannot be chosen yet. */
  later?: string | undefined
  /** How many results one choice finds while the other groups stay as they are. */
  count?: (value: string) => number
  /** How a choice reads on its own, away from its group. */
  word?: (label: string) => string
}
/** A list longer than this gets a field to find a choice by name. */
const LONG = 12
let made = 0

/** Narrows a long list as its name is typed. Nothing is unticked by being out of sight. */
function finder(name: string, list: HTMLElement) {
  const field = el('input', 'filter-find')
  field.type = 'search'
  field.placeholder = t('Find', 'Hanapin', 'Trova')
  field.setAttribute('aria-label', fill(t('Find: {name}', 'Hanapin: {name}', 'Trova: {name}'), { name }))
  field.autocomplete = 'off'
  const none = el('p', 'quiet')
  none.setAttribute('role', 'status')
  field.addEventListener('input', () => {
    const words = field.value.trim().toLocaleLowerCase(writing)
    let shown = 0
    for (const option of list.children) {
      if (!(option instanceof HTMLElement)) continue
      option.hidden = !option.dataset.label?.includes(words)
      if (!option.hidden) shown++
    }
    none.textContent = shown ? '' : t('No match.', 'Walang tugma.', 'Nessun risultato.')
  })
  return [field, none]
}
/** One group, folded to a line that says what is chosen in it. */
export function row(group: Group, changed: () => void, counted: (found: number) => string) {
  const { name, options, chosen, none, note, later, count } = group
  const value = el('span', 'filter-value')
  const describe = () => {
    const picked = options.filter((option) => chosen.has(option.value)).map((option) => option.label)
    value.textContent = picked.join(', ') || (none ?? t('Any', 'Kahit ano', 'Qualsiasi'))
    value.classList.toggle('set', picked.length > 0)
  }
  const list = el('div', 'filter-options')
  const tallies: (() => void)[] = []
  for (const { value: key, label } of options) {
    const option = checking(label, chosen.has(key), (on) => {
      if (on) chosen.add(key)
      else chosen.delete(key)
      describe()
      tally()
      changed()
    })
    option.dataset.label = label.toLocaleLowerCase(writing)
    option.append(label)
    if (count) {
      // The number is for the eye. A screen reader hears it in words, after the name.
      const seen = el('small', 'filter-count')
      seen.setAttribute('aria-hidden', 'true')
      const said = el('i', '')
      said.hidden = true
      said.id = `filter-count-${made++}`
      option.querySelector('input')?.setAttribute('aria-describedby', said.id)
      option.append(seen, said)
      tallies.push(() => {
        const found = count(key)
        seen.textContent = String(found)
        said.textContent = counted(found)
        option.classList.toggle('empty', !found && !chosen.has(key))
      })
    }
    list.append(option)
  }
  const tally = () => {
    for (const refresh of tallies) refresh()
  }
  describe()
  const fold = el(
    'details',
    'filter-row',
    el('summary', '', el('span', '', name), value, icon(ChevronDown, 17)),
    note && el('p', 'quiet', note),
    ...(options.length > LONG ? finder(name, list) : []),
    list,
    later && el('p', 'quiet later', later),
  )
  // Rows sharing a name close each other, so only one list shows at a time.
  fold.setAttribute('name', 'filter')
  fold.addEventListener('toggle', () => {
    if (!fold.open) return
    // Choices made in another row change these numbers, so they are counted on opening.
    tally()
    // The row that closed may have pulled this one out of sight. A long list starts at its top.
    const tall = fold.offsetHeight > (fold.parentElement?.clientHeight ?? 0)
    fold.scrollIntoView({ block: tall ? 'start' : 'nearest', behavior: motion() ? 'smooth' : 'instant' })
  })
  return fold
}
