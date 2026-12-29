import './quiet.ts'
import { ask, whenOver } from './api.ts'
import { announce, bones, el, empty } from './dom.ts'
import { enrolPage, enterPage, verifyPage } from './enter.ts'
import { closeSheet } from './overlay.ts'
import * as reads from './reads.ts'
import { type Inside, inside } from './shell.ts'
import { TROUBLE } from './words.ts'

type Me = ReturnType<typeof reads.me.parse>
/** Where this page stands. Whatever happens leads through `stand`. */
type State =
  | { at: 'asking' }
  | { at: 'away' }
  | { at: 'out'; note: string }
  | { at: 'code'; me: Me }
  | { at: 'in'; me: Me }

const root = el('div', 'root')
document.body.append(root)
let desk: Inside | null = null
let ending = 0

function stand(state: State) {
  // The address keeps the page that was asked for, so signing in again leads back to it.
  if (state.at !== 'in') {
    desk?.close()
    desk = null
    clearTimeout(ending)
    closeSheet()
  }
  root.replaceChildren(draw(state))
  if (state.at === 'out') root.querySelector('input')?.focus()
  if (state.at === 'code' && state.me.step === 'verify') root.querySelector('input')?.focus()
}
function draw(state: State): Node {
  const again = () => stand({ at: 'out', note: '' })
  switch (state.at) {
    case 'asking':
      return el('main', 'door', bones('title', 1), bones('field', 2))
    case 'away':
      return el(
        'main',
        'door',
        empty('No answer', TROUBLE.accounts_unavailable, { name: 'Try again', go: () => void begin() }),
      )
    case 'out':
      return enterPage(state.note, arrived)
    case 'code':
      return state.me.step === 'enrol' ? enrolPage(arrived, again) : verifyPage(arrived, again)
    case 'in':
      desk = inside(state.me.email, leave)
      return desk.node
  }
}
function arrived(me: Me) {
  if (me.step !== 'in') return stand({ at: 'code', me })
  // The server ends the sign-in by itself. This only says so in time. A clock that is far off here
  // says nothing: then the next call finds out.
  const rest = me.until - Date.now()
  clearTimeout(ending)
  if (rest > 0) ending = window.setTimeout(ended, Math.min(rest, 3_600_000))
  stand({ at: 'in', me })
}
function ended() {
  stand({ at: 'out', note: TROUBLE.sign_in })
}
async function leave() {
  const answer = await ask(reads.left, 'leave', { method: 'POST', body: {} })
  // Unless the server took the sign-in away it is still good, and it would be untrue to say otherwise.
  if (answer.kind === 'refused') return announce('You are still signed in. Try again.')
  history.replaceState(null, '', location.pathname)
  stand({ at: 'out', note: 'You left.' })
}
async function begin() {
  stand({ at: 'asking' })
  const answer = await ask(reads.me, 'me')
  if (answer.kind === 'ok') return arrived(answer.value)
  const out = ['sign_in', 'no_owner', 'second_factor'].includes(answer.code)
  stand(out ? { at: 'out', note: '' } : { at: 'away' })
}
whenOver((code) => {
  if (desk) stand({ at: 'out', note: TROUBLE[code] })
})
void begin()
