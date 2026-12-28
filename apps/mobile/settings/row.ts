/**
 * One row of the settings: a small bare mark, its name, what it is set to on the far side, and
 * either a chevron or a switch, never both. What it does is one hidden line: the search reads
 * it, and a screen reader says it after the name. The search also reads a list of everyday
 * words (everyday.ts) that nobody sees or hears.
 */
import { ChevronRight, type Glyph } from '../icons.ts'
import { el, icon } from '../ui.ts'

export type Row = {
  /** The list item that holds the row. Hiding it takes the row out of the list. */
  item: HTMLLIElement
  /** What is pressed. */
  root: HTMLElement
  name: string
  about: string
  /** Everyday words it is also found by. Neither shown nor spoken. */
  words: string
  /** What it is set to now. `said` is the whole row in one phrase, where the app has one. */
  set(value: string, said?: string): void
  /** Reads its value again, after something else changed it. */
  refresh(): void
}
type Told = { glyph: Glyph; name: string; about: string; words?: string }
let made = 0

function row(root: HTMLElement, { glyph, name, about, words = '' }: Told, end: Element | null): Row {
  const now = el('span', 'set-now')
  now.hidden = true
  const said = el('span', '', about)
  said.id = `set-about-${++made}`
  said.hidden = true
  root.className = 'set-row'
  root.setAttribute('aria-describedby', said.id)
  // The space is for a screen reader and for whoever copies the row. A row lays its parts out itself.
  root.append(icon(glyph, 22), el('span', 'set-name', name), ' ', now, ...(end ? [end] : []))
  return {
    item: el('li', '', root, said),
    root,
    name,
    about,
    words,
    set(value, phrase) {
      now.textContent = value
      now.hidden = !value
      // A phrase from before would no longer hold the words on the row, so it never outlives them.
      if (phrase) root.setAttribute('aria-label', phrase)
      else root.removeAttribute('aria-label')
    },
    refresh() {},
  }
}
const chevron = () => {
  const mark = icon(ChevronRight, 18)
  mark.classList.add('set-go')
  return mark
}
/** A row that leads to another page. */
export function rowTo(href: string, told: Told) {
  const link = el('a')
  link.href = href
  return row(link, told, chevron())
}
/**
 * A row that opens something here. One that does its only thing at once shows no way onward:
 * the version, which is copied.
 */
export function rowFor(told: Told, press: () => void, onward = true) {
  const node = el('button')
  node.type = 'button'
  node.addEventListener('click', press)
  return row(node, told, onward ? chevron() : null)
}
/** A row that is on or off. The whole row is the switch, so a thumb cannot miss it. */
export function rowSwitch(told: Told, on: boolean, change: (on: boolean) => void) {
  const node = el('button')
  node.type = 'button'
  node.setAttribute('role', 'switch')
  node.setAttribute('aria-checked', String(on))
  node.addEventListener('click', () => {
    const next = node.getAttribute('aria-checked') !== 'true'
    node.setAttribute('aria-checked', String(next))
    change(next)
  })
  return row(node, told, el('span', 'toggle-track set-track', el('i')))
}
/** A quiet heading over one soft surface. */
export function group(name: string, rows: readonly Row[]) {
  const heading = el('h2', '', name)
  heading.id = `set-group-${++made}`
  const root = el('section', 'set-group', heading, el('ul', 'set-list', ...rows.map(({ item }) => item)))
  root.setAttribute('aria-labelledby', heading.id)
  return { root, name, rows }
}
export type Group = ReturnType<typeof group>
