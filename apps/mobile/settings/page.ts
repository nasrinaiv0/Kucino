/**
 * The settings: one list of short rows in groups, with a field above it to find a row in. What
 * the person eats is here too, and the heavier choices lie one tap further: the look, and their
 * data. The field is empty again whenever the page is made anew, so nothing typed is carried on.
 */
import { Search } from '../icons.ts'
import { head } from '../shell/chrome.ts'
import { settingsName } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { button, el, fill, icon, t } from '../ui.ts'
import { matches } from './find.ts'
import { maker, papers } from './papers.ts'
import { type Doing, yours } from './yours.ts'

type Actions = Omit<Doing, 'spoken'> & {
  /** Draws this page again, in another language. */
  again: () => void
  back: HTMLElement
  /** The address shown before this page. Come back from one of its rows, that row has the focus. */
  from: string
}
/** The language was just chosen here, so its row gets the focus back on the page drawn anew. */
let spoken = false

export function settingsPage({ again, back, from, ...doing }: Actions): Page {
  const name = settingsName()
  const first = yours({
    ...doing,
    spoken() {
      spoken = true
      again()
    },
  })
  const groups = [...first.groups, ...papers()]
  const hint = t('Search settings', 'Maghanap sa mga setting', 'Cerca nelle impostazioni')
  const field = el('input')
  field.type = 'search'
  // One word under the heading "Settings": the longer one was cut where the text is very large.
  field.placeholder = t('Find', 'Hanapin', 'Trova')
  field.autocomplete = 'off'
  field.spellcheck = false
  field.enterKeyHint = 'search'
  field.setAttribute('aria-label', hint)
  const said = el('p', '')
  const none = el(
    'div',
    'set-none',
    said,
    button(
      'small-action',
      null,
      () => {
        field.value = ''
        find()
        field.focus()
      },
      t('Clear', 'Alisin', 'Azzera'),
    ),
  )
  none.setAttribute('role', 'status')
  /** Shows the rows that fit what is typed. A row hidden for its own reasons stays hidden. */
  function find() {
    const query = field.value.trim()
    let shown = 0
    for (const { root, name: heading, rows } of groups) {
      let here = 0
      for (const row of rows) {
        const fits = matches(query, [row.name, row.about, heading, row.words])
        row.item.classList.toggle('set-out', !fits)
        if (fits && !row.item.hidden) here += 1
      }
      root.hidden = here === 0
      shown += here
    }
    none.hidden = shown > 0
    said.textContent = fill(
      t(
        'No settings match “{query}”',
        'Walang setting na tugma sa “{query}”',
        'Nessuna impostazione per “{query}”',
      ),
      { query },
    )
  }
  field.addEventListener('input', find)
  function refresh() {
    for (const { rows } of groups) for (const row of rows) row.refresh()
    find()
  }
  refresh()
  const root = el(
    'main',
    'page settings',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', name)),
      el('label', 'set-find', icon(Search, 18), field),
      none,
      el('div', 'set-groups', ...groups.map((one) => one.root)),
      el('p', 'set-maker', maker()),
    ),
    head(name),
    back,
  )
  return {
    root,
    title: `${name} · Kucino`,
    attached() {
      // The row that led away: a keyboard goes on from where it was, not from the top again.
      const led = groups
        .flatMap(({ rows }) => rows)
        .find(({ root: row }) => row.getAttribute('href') === from)
      if (spoken) first.language.root.focus({ preventScroll: true })
      else led?.root.focus({ preventScroll: true })
      spoken = false
    },
    refresh,
  }
}
