import type { OwnerPerson } from '../../../packages/contracts/owner.ts'
import { ask } from '../api.ts'
import { announce, append, bones, button, el, empty, heading, line } from '../dom.ts'
import { field } from '../fields.ts'
import * as reads from '../reads.ts'
import type { Route } from '../route.ts'
import type { Page } from '../shell.ts'
import { TROUBLE } from '../words.ts'
import { onePerson } from './person.ts'
import { type Row, row } from './row.ts'

/** People by their address, and the one that is open beside the list, or over it on a phone. */
export function peoplePage(first: Route): Page {
  const rows = new Map<string, Row>()
  const search = field('Search by address', 'search', {
    placeholder: 'Search by address',
    autocomplete: 'off',
    spellcheck: false,
    enterKeyHint: 'search',
  })
  search.input.setAttribute('autocapitalize', 'none')
  search.node.classList.add('search')
  const list = el('ul', 'list')
  const said = line('unseen')
  const below = el('div', 'below')
  const beside = el('section', 'beside')
  beside.setAttribute('aria-label', 'The person')
  const node = el(
    'div',
    'people',
    heading('People'),
    el('div', 'finder', search.node, said, list, below),
    beside,
  )
  let asking = new AbortController()
  let timer = 0
  let chosen: string | null = null
  /** How far down the list was when somebody was opened, to come back to the same place. */
  let depth = 0

  async function find(next: string | null = null) {
    asking.abort()
    asking = new AbortController()
    const { signal } = asking
    const starts = search.input.value.trim()
    // While somebody types, the last answer stays until the next one is there.
    if (!rows.size) below.replaceChildren(bones('person', 6))
    const query = new URLSearchParams({ starts, ...(next ? { after: next } : {}) })
    const answer = await ask(reads.people, `people?${query}`, { signal })
    if (signal.aborted) return
    if (next === null) {
      rows.clear()
      list.replaceChildren()
    }
    if (answer.kind === 'refused') {
      const again = { name: 'Try again', go: () => void find(next) }
      below.replaceChildren(empty('Nothing came', TROUBLE[answer.code], again))
      return
    }
    for (const person of answer.value.people) {
      const made = row(person)
      made.mark(person.id === chosen)
      rows.set(person.id, made)
      append(list, made.node)
    }
    said.textContent = rows.size ? `${rows.size} shown` : 'Nobody found'
    const { next: more } = answer.value
    const act = more && button('soft', () => void find(more), 'Show more')
    const nobody = starts
      ? empty('Nobody found', `No address begins with “${starts}”.`)
      : empty('Nobody yet', 'Everybody who signs in to Kucino is listed here.')
    below.replaceChildren(...(rows.size ? (act ? [act] : []) : [nobody]))
  }
  const one = onePerson(beside, {
    changed(person: OwnerPerson) {
      rows.get(person.id)?.show(person)
    },
    deleted(person: OwnerPerson) {
      rows.get(person.id)?.node.remove()
      rows.delete(person.id)
      announce('The person was deleted.')
      location.hash = '#people'
      if (!rows.size) void find()
    },
  })
  function go(route: Route) {
    const id = route.page === 'people' ? route.id : null
    const was = chosen
    if (!was && id) depth = window.scrollY
    chosen = id
    for (const [key, { mark }] of rows) mark(key === id)
    node.toggleAttribute('data-open', id !== null)
    one.open(id, id ? (rows.get(id)?.person() ?? null) : null)
    // On a phone the person takes the place of the list. On a computer the list stays where it is.
    if (getComputedStyle(node).display === 'grid') return
    window.scrollTo(0, id ? 0 : depth)
    if (id) beside.querySelector('h2')?.focus({ preventScroll: true })
    else if (was) rows.get(was)?.link.focus({ preventScroll: true })
  }
  search.input.addEventListener('input', () => {
    clearTimeout(timer)
    timer = window.setTimeout(() => void find(), 220)
  })
  void find()
  go(first)
  return {
    node,
    go,
    close() {
      clearTimeout(timer)
      asking.abort()
      one.close()
    },
  }
}
