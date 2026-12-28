/**
 * One part of "Me": a heading, a quiet number where it helps, and under it either what is there
 * or one row that says why nothing is. That row is as tall whatever it says, so the page does not
 * move when the answer comes.
 */
import { type Glyph, Refresh, WifiOff } from '../icons.ts'
import { entry, entryTo } from '../shell/entry.ts'
import { type Child, el, icon, t, writing } from '../ui.ts'

/** What is known of the things only the server can say. */
export type Heard = 'yes' | 'waiting' | 'offline' | 'silent'
type Top = {
  title: string
  /** How many there are, where not all of them can be seen at once. */
  count?: number
  /** The one way onward that stands beside the heading. */
  more?: HTMLElement
  busy?: boolean
}
let named = 0

export function part({ title, count, more, busy }: Top, ...inside: Child[]) {
  const name = el('h2', '', title)
  name.id = `mine-${named++}`
  // Where the part is drawn again under a finger or a key, the heading takes the focus.
  name.tabIndex = -1
  const top = el('div', 'section-top', name)
  if (count) {
    // The list says how many it holds to a screen reader, so this is for the eye only.
    const number = el('span', 'me-count', new Intl.NumberFormat(writing).format(count))
    number.setAttribute('aria-hidden', 'true')
    top.append(number)
  }
  if (more) top.append(more)
  const root = el('section', 'mine-part', top, ...inside)
  root.setAttribute('aria-labelledby', name.id)
  if (busy) root.setAttribute('aria-busy', 'true')
  return root
}
/** A list of rows on one soft surface. */
export const rows = (items: readonly HTMLElement[]) =>
  el('ul', 'me-list', ...items.map((item) => el('li', '', item)))

/** Nothing here: one line, and the one thing that changes that. */
export const empty = (title: string, glyph: Glyph, says: string, href: string, leads: string) =>
  part({ title }, entryTo(href, glyph, says, leads))

/**
 * The server has not said yet, or could not be asked, or did not answer. Never "nothing": an
 * empty list would be a guess.
 */
export function unheard(title: string, glyph: Glyph, heard: Exclude<Heard, 'yes'>, again: () => void) {
  if (heard === 'waiting') {
    const line = el(
      'p',
      'row entry me-wait',
      icon(glyph, 24),
      el('span', 'row-text', el('span', '', t('One moment…', 'Sandali lang…', 'Un momento…'))),
    )
    return part({ title, busy: true }, line)
  }
  const says =
    heard === 'offline'
      ? t('No connection.', 'Walang koneksyon.', 'Nessuna connessione.')
      : t('Kucino did not answer.', 'Hindi sumagot ang Kucino.', 'Kucino non ha risposto.')
  const row = entry(heard === 'offline' ? WifiOff : Refresh, says, again)
  row.set(t('Try again', 'Subukan muli', 'Riprova'))
  row.root.classList.add('me-again')
  return part({ title }, row.root)
}
