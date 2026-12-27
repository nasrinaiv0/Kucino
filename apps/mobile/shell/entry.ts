import { ChevronRight, type Glyph } from '../icons.ts'
import { button, el, icon } from '../ui.ts'

/** A row that leads on: a mark, its name, and under it what it is set to or where it goes. */
function parts(glyph: Glyph, name: string, value: string) {
  const now = el('small', '', value)
  now.hidden = !value
  const words = el('span', 'row-text', el('strong', '', name), ' ', now)
  return { now, inside: [icon(glyph, 24), words, icon(ChevronRight, 18)] }
}
/** Such a row to another page. */
export function entryTo(href: string, glyph: Glyph, name: string, value = '') {
  const link = el('a', 'row entry', ...parts(glyph, name, value).inside)
  link.href = href
  return link
}
/** Such a row that opens something here, and says what it is set to now. */
export function entry(glyph: Glyph, name: string, press: () => void) {
  const { now, inside } = parts(glyph, name, '')
  const root = button('row entry', null, press, ...inside)
  return {
    root,
    /** `said` is the whole row in one phrase, where the app has one. */
    set(value: string, said?: string) {
      now.textContent = value
      now.hidden = false
      if (said) root.setAttribute('aria-label', said)
    },
  }
}
