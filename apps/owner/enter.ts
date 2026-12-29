import type { z } from 'zod'
import { type Answer, ask } from './api.ts'
import { bones, busy, button, copied, el, heading, isBusy, line } from './dom.ts'
import { field } from './fields.ts'
import { firstTime } from './first.ts'
import * as reads from './reads.ts'
import { carried, keep, whole } from './setup.ts'
import { TROUBLE } from './words.ts'

type Me = z.output<typeof reads.me>
type Said = (me: Me) => void

/** The first page: address and password, then the code. Each step is one question and one button. */
export function enterPage(note: string, next: Said) {
  const address = field('Email address', 'email', {
    autocomplete: 'username',
    required: true,
    spellcheck: false,
  })
  address.input.setAttribute('autocapitalize', 'none')
  const word = field('Password', 'password', { autocomplete: 'current-password', required: true })
  const first = firstTime()
  const form = question('Kucino owner', note, 'Sign in', [address.node, word.node, first.node], async () => {
    const [email, password] = [address.input.value.trim(), word.input.value]
    if (!email || !password) return 'Type your address and your password.'
    const setup = first.code()
    if (setup !== '' && !whole(setup)) return 'The set-up code has twelve letters and digits.'
    keep('')
    const body = { email, password, ...(setup ? { setup } : {}) }
    const answer = await ask(reads.me, 'enter', { method: 'POST', body })
    if (answer.kind === 'ok') {
      if (answer.value.setup) keep(setup)
      next(answer.value)
      return ''
    }
    word.input.value = ''
    if (answer.code !== 'wrong' && answer.code !== 'invalid_request') return TROUBLE[answer.code]
    // The server tells nobody which of them was wrong, and neither does this page.
    return setup
      ? 'The sign-in did not work. A set-up code works for 30 minutes and a few tries.'
      : 'The sign-in did not work.'
  })
  return form.node
}
/** The six digits of the authenticator app. The sixth sends them. */
function codeField(send: () => void) {
  const code = field('Code', 'text', { autocomplete: 'one-time-code', inputMode: 'numeric', maxLength: 7 })
  code.input.classList.add('code')
  code.input.addEventListener('input', () => {
    code.input.value = code.input.value.replace(/\D/g, '').slice(0, 6)
    if (code.input.value.length === 6) send()
  })
  return code
}
async function verify(input: HTMLInputElement, next: Said) {
  if (input.value.length < 6) return 'The code has six digits.'
  const answer = await ask(reads.me, 'verify', { method: 'POST', body: { code: input.value, ...carried() } })
  if (answer.kind === 'ok') {
    keep('')
    next(answer.value)
    return ''
  }
  input.value = ''
  input.focus()
  return answer.code === 'wrong' ? 'That code did not work. Wait for the next one.' : TROUBLE[answer.code]
}
export function verifyPage(next: Said, again: () => void) {
  const code = codeField(() => form.send())
  const form = question(
    'Your code',
    'Six digits from your authenticator app.',
    'Go on',
    [code.node],
    () => verify(code.input, next),
    button('plain', again, 'Use another address'),
  )
  return form.node
}
/** The first time only: the picture for the authenticator app, the key as text, and the first code. */
export function enrolPage(next: Said, again: () => void) {
  const code = codeField(() => form.send())
  const place = el('div', 'enrol', bones('square', 1))
  const form = question(
    'Set up your code',
    'Scan this with an authenticator app, such as Passwords or Google Authenticator. Then type the code it shows.',
    'Go on',
    [place, code.node],
    () => verify(code.input, next),
    button('plain', again, 'Use another address'),
  )
  void ask(reads.enrolment, 'factor', { method: 'POST', body: carried() }).then((answer) =>
    place.replaceChildren(...shown(answer)),
  )
  return form.node
}
function shown(answer: Answer<z.output<typeof reads.enrolment>>): Node[] {
  if (answer.kind === 'refused') return [el('p', 'said wrong', TROUBLE[answer.code])]
  const { qr, secret } = answer.value
  const picture = el('img', 'qr')
  picture.alt = 'QR code for your authenticator app'
  // As a picture and never as markup: nothing in it can run or load anything.
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}`
  const said = line('unseen')
  const copy = button('soft', async () => {
    const done = await copied(secret)
    copy.textContent = done ? 'Copied' : 'Hold the key to copy it'
    said.textContent = copy.textContent
  })
  copy.textContent = 'Copy the key'
  const key = el('code', 'secret', (secret.match(/.{1,4}/g) ?? []).join(' '))
  return [picture, el('p', 'quiet', 'On this device? Copy the key into the app instead.'), key, copy, said]
}
/** A heading, a line, a few fields, one button. `send` answers with what went wrong, or nothing. */
function question(
  title: string,
  about: string,
  act: string,
  fields: Node[],
  work: () => Promise<string>,
  more?: Node,
) {
  const said = line('said wrong')
  const go = el('button', 'main', act)
  go.type = 'submit'
  const form = el('form', 'question', ...fields, said, go, more)
  form.noValidate = true
  const send = async () => {
    if (isBusy(go)) return
    said.textContent = ''
    said.textContent = await busy(go, work())
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    void send()
  })
  const node = el('main', 'door', heading(title), about ? el('p', 'quiet', about) : null, form)
  return { node, send }
}
