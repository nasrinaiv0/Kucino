/** What stands around the words of a page to read: the top line, the heading card and the tabs. */
import { LEGAL_PAGES, POLICIES, type Policy } from '../../../packages/domain/legal.ts'
import { ChevronLeft } from '../icons.ts'
import { logo } from '../shell/logo.ts'
import { SETTINGS, stepping } from '../shell/me.ts'
import { el, icon, t, tongue } from '../ui.ts'

/** How tall Kucino's mark stands beside the title. */
const MARK = 34

/** A plain line: the way back at the start, and the page's name in the middle, only for the eye. */
export function topLine() {
  const name = el('span', 'reading-name')
  name.setAttribute('aria-hidden', 'true')
  const arrow = icon(ChevronLeft)
  arrow.classList.add('way')
  const back = stepping(el('a', 'reading-back', arrow, el('span', '', t('Back', 'Bumalik', 'Indietro'))))
  back.href = SETTINGS
  return {
    root: el('div', 'reading-top', back, name),
    call: (text: string) => {
      name.textContent = text
    },
  }
}
/** Whose page this is, its title, and the day its words are from once they are there. */
export function headingCard() {
  const title = el('h1')
  title.id = 'reading-title'
  // As tall as its words from the start, so nothing moves when the day comes.
  const day = el('p', 'reading-day')
  // The law's words are kept in the one language they were written in.
  const english =
    !tongue.startsWith('en') &&
    el('p', '', t('This text is in English.', 'Nasa Ingles ang tekstong ito.', 'Questo testo è in inglese.'))
  const maker = el('p', '', 'Kucino by NasrinAI')
  maker.lang = 'en'
  const brand = el('span', 'reading-brand', logo(MARK), el('span', '', 'Kucino'))
  brand.setAttribute('aria-hidden', 'true')
  return {
    root: el('header', 'reading-card reading-heading', el('div', '', maker, title, day, english), brand),
    id: title.id,
    call: (text: string) => {
      title.textContent = text
    },
    date: (words: HTMLElement | null) => {
      day.replaceChildren(...(words ? [words] : []))
      day.hidden = !words
    },
  }
}
const TABS: Record<Policy, () => string> = {
  terms: () => t('Terms', 'Mga tuntunin', 'Termini'),
  privacy: () => t('Privacy', 'Privacy', 'Privacy'),
  delete: () => t('Erase data', 'Burahin ang datos', 'Cancella dati'),
}
/** The three policies as equal tabs. Each is a link. A plain press changes the words in place. */
export function policyTabs(open: Policy, choose: (next: Policy, address: string) => void) {
  let current = open
  const links = POLICIES.map((id) => {
    const link = el('a', '', TABS[id]())
    link.href = LEGAL_PAGES.find((page) => page.id === id)?.inApp ?? ''
    link.addEventListener('click', (event) => {
      // Asked to open somewhere else, it stays a link like any other.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (id === current) return
      current = id
      mark()
      choose(id, link.hash)
    })
    return link
  })
  /** The style sheet moves the fill to the tab that is marked. */
  function mark() {
    links.forEach((link, at) => {
      if (POLICIES[at] === current) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    })
  }
  mark()
  return el('nav', 'reading-tabs', ...links, el('span', 'reading-fill'))
}
