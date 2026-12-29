import type { OwnerPerson } from '../../../packages/contracts/owner.ts'
import { ChevronLeft, Trash } from '../../mobile/icons.ts'
import { ask } from '../api.ts'
import { same } from '../changes.ts'
import { ago, longDay } from '../dates.ts'
import { announce, bones, button, el, empty, icon } from '../dom.ts'
import { Calendar } from '../icons.ts'
import { menu } from '../overlay.ts'
import * as reads from '../reads.ts'
import { TROUBLE, type Trouble } from '../words.ts'
import { deleteSheet, endSheet } from './away.ts'
import { giveSheet } from './give.ts'
import { standingOf } from './plan.ts'

type State =
  | { at: 'none' }
  | { at: 'asking' }
  | { at: 'shown'; person: OwnerPerson }
  | { at: 'missing'; code: Trouble; again: () => void }
type Told = { changed: (person: OwnerPerson) => void; deleted: (person: OwnerPerson) => void }

/** The person that is open: the plan with its one button, a few facts, and the rest behind a menu. */
export function onePerson(place: HTMLElement, told: Told) {
  let asking = new AbortController()
  const back = el('a', 'back', icon(ChevronLeft, 20), 'People')
  back.href = '#people'
  const put = (state: State) => place.replaceChildren(...draw(state))
  const became = (said: string) => (person: OwnerPerson) => {
    told.changed(person)
    put({ at: 'shown', person })
    announce(said)
    place.querySelector('h2')?.focus({ preventScroll: true })
  }
  function draw(state: State): Node[] {
    switch (state.at) {
      case 'none':
        return [empty('Nobody chosen', 'Choose a person in the list.')]
      case 'asking':
        return [back, bones('title', 1), bones('plan', 1), bones('fact', 4)]
      case 'missing':
        return [
          back,
          state.code === 'unavailable'
            ? empty('Nobody here', 'This person is no longer in Kucino.')
            : empty('Nothing came', TROUBLE[state.code], { name: 'Try again', go: state.again }),
        ]
      case 'shown':
        return [back, ...shown(state.person)]
    }
  }
  function shown(person: OwnerPerson): Node[] {
    const standing = standingOf(person)
    const name = el('h2', 'address', person.email)
    name.tabIndex = -1
    const give = () =>
      giveSheet(person, became(standing.kind === 'gift' ? 'The end was changed.' : 'Premium was given.'))
    const more = [
      ...(standing.kind === 'gift' ? [{ name: 'Change the end', glyph: Calendar, go: give }] : []),
      // An owner, and somebody whose store would go on charging, cannot be deleted here.
      ...(person.owner || standing.kind === 'bought'
        ? []
        : [
            {
              name: 'Delete this person',
              glyph: Trash,
              grave: true,
              go: () => deleteSheet(person, () => told.deleted(person)),
            },
          ]),
    ]
    const plan = el(
      'div',
      'plan',
      el('p', 'plan-name', standing.kind === 'free' ? 'Free' : 'Premium'),
      standing.about && el('p', 'quiet', standing.about),
      standing.kind === 'free' && button('main', give, 'Give Premium'),
      standing.kind === 'gift' &&
        button('main', () => endSheet(person, became('Premium was ended.')), 'End Premium'),
    )
    const now = new Date()
    const facts = [
      ['Joined', longDay(new Date(person.joined))],
      ['Last seen', person.lastSeen ? ago(new Date(person.lastSeen), now) : 'Not yet'],
      ['Saved dishes', String(person.hearts)],
      ['Cooked meals', String(person.meals)],
      ...(person.owner ? [['Role', 'Owner of Kucino']] : []),
    ]
    return [
      el('header', 'person-head', name, more.length > 0 && menu('More', more)),
      plan,
      el(
        'dl',
        'facts',
        ...facts.map(([what = '', how = '']) => el('div', '', el('dt', '', what), el('dd', '', how))),
      ),
    ]
  }
  async function open(id: string | null, known: OwnerPerson | null) {
    asking.abort()
    if (!id) return put({ at: 'none' })
    asking = new AbortController()
    const { signal } = asking
    put(known ? { at: 'shown', person: known } : { at: 'asking' })
    const answer = await ask(reads.person, `people/${id}`, { signal })
    if (signal.aborted) return
    if (answer.kind === 'ok') {
      // Drawn again only if something is different: a menu may be open by now.
      if (!same(answer.value, known)) put({ at: 'shown', person: answer.value })
      told.changed(answer.value)
    } else if (!known || answer.code === 'unavailable')
      put({ at: 'missing', code: answer.code, again: () => void open(id, null) })
  }
  return {
    open: (id: string | null, known: OwnerPerson | null) => void open(id, known),
    close: () => asking.abort(),
  }
}
