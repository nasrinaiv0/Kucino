import { ask } from './api.ts'
import { moment } from './dates.ts'
import { bones, button, el, empty, heading } from './dom.ts'
import * as reads from './reads.ts'
import type { Route } from './route.ts'
import { sentence } from './sentences.ts'
import type { Page } from './shell.ts'
import { TROUBLE } from './words.ts'

/** What was changed here, newest first, one plain sentence each. */
export function historyPage(_: Route, me: string): Page {
  const list = el('ol', 'log')
  const below = el('div', 'below')
  const leaving = new AbortController()
  const { signal } = leaving
  async function more(before: number | null) {
    if (before === null) below.replaceChildren(bones('entry', 8))
    const answer = await ask(reads.log, before === null ? 'log' : `log?before=${before}`, { signal })
    if (signal.aborted) return
    if (answer.kind === 'refused') {
      const again = { name: 'Try again', go: () => void more(before) }
      below.replaceChildren(empty('Nothing came', TROUBLE[answer.code], again))
      return
    }
    const now = new Date()
    for (const line of answer.value.lines) {
      const at = el('time', '', moment(new Date(line.at), now))
      at.dateTime = line.at
      // Whose change it was matters only where it was somebody else's.
      const other = line.owner === me ? null : el('small', '', `By ${line.owner ?? 'an owner who is gone'}`)
      list.append(el('li', '', at, el('span', 'address', sentence(line, now), other)))
    }
    const { next } = answer.value
    const nothing = empty('Nothing yet', 'Every change you make here is written down on this page.')
    below.replaceChildren(
      ...(next !== null ? [button('soft', () => void more(next), 'Show more')] : []),
      ...(list.childElementCount ? [] : [nothing]),
    )
  }
  void more(null)
  return { node: el('div', 'narrow', heading('History'), list, below), close: () => leaving.abort() }
}
