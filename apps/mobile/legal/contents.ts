/** What lies before and after the words of a policy: the list of its parts, and the foot of the page. */
import type { Section } from '../../../packages/contracts/legal.ts'
import { ChevronDown } from '../icons.ts'
import { button, el, icon, t } from '../ui.ts'

/** Shows a part of the page, and takes the keyboard and the screen reader along. */
function go(to: HTMLElement | null) {
  to?.focus({ preventScroll: true })
  to?.scrollIntoView({ block: 'start' })
}
/** The number of a part. The page makes it, so it is not in the words and is not read aloud. */
export function numbered(at: number) {
  const number = el('span', '', `${at}. `)
  number.setAttribute('aria-hidden', 'true')
  return number
}
export const headingId = (at: number) => `reading-part-${at}`

/** A line that opens to what is under it, with a small arrow at its end. */
export const unfolding = (title: string | HTMLElement) => el('summary', '', title, icon(ChevronDown, 18))

/** The names of the parts, folded shut. Each leads to its part. */
export function contents(sections: readonly Section[]) {
  const list = el(
    'ul',
    '',
    ...sections.map(({ heading }, index) =>
      el(
        'li',
        '',
        button(
          '',
          null,
          () => go(document.getElementById(headingId(index + 1))),
          numbered(index + 1),
          heading,
        ),
      ),
    ),
  )
  list.lang = 'en'
  list.dir = 'ltr'
  return el(
    'details',
    'reading-contents',
    unfolding(t('On this page', 'Nasa pahinang ito', 'In questa pagina')),
    list,
  )
}
/** The version, the page about deleting an account, and the way back up where there is a list. */
export function foot(version: HTMLElement, id: string) {
  const removal = el('a', '', t('Delete account', 'Burahin ang account', 'Elimina account'))
  removal.href = '#/legal/account'
  const up = button(
    '',
    null,
    () => go(document.querySelector<HTMLElement>('.reading-contents summary')),
    t('Back to contents', 'Bumalik sa listahan', 'Torna all’indice'),
  )
  const listed = id !== 'account' && id !== 'support'
  return el('div', 'reading-end', el('p', '', version), id !== 'account' && removal, listed && up)
}
