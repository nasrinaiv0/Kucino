/**
 * Signing in, one question at a time: the address, then the code that was sent to it. The admin
 * comes in by the same two steps. The answer is the same for every address, so nobody can find
 * out here whose address is known, or which is the admin's.
 */
import type { Kitchen } from '../data.ts'
import { startAgain } from '../shell/after.ts'
import { button, el, fill, t } from '../ui.ts'
import { signInName } from './names.ts'
import { enter, sendCode, type Trouble } from './session.ts'
import { notNow, troubleWords } from './words.ts'

export type Step =
  | { at: 'email'; email: string }
  | { at: 'admin'; email: string }
  | { at: 'code'; email: string; from: 'email' | 'admin'; sent: number }
/** The server lets the same address ask again after this long. */
const AGAIN = 60_000
/** Kucino's codes have eight digits; the server takes six to ten. */
const CODE = /^\d{6,10}$/
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Told = { why: Trouble | null; busy: boolean }
type Shown = { title: string; body: HTMLElement; field: HTMLInputElement; dispose: () => void }
type Doing = {
  kitchen: Kitchen
  go: (step: Step, side: number) => void
  /** Goes on as a guest. */
  guest: () => void
}
function field(name: string, set: Partial<HTMLInputElement>) {
  const input = el('input', 'account-field')
  Object.assign(input, set)
  input.required = true
  input.spellcheck = false
  input.setAttribute('aria-label', name)
  return input
}
/** A field, what went wrong with it, and the one button. Enter on the keyboard presses it. */
function form(input: HTMLInputElement, press: string, send: (value: string) => Promise<Trouble | null>) {
  const said = el('p', 'account-said')
  said.id = 'account-said'
  said.setAttribute('role', 'alert')
  input.setAttribute('aria-describedby', said.id)
  const go = button('primary', null, () => {}, press)
  go.type = 'submit'
  const root = el('form', 'account-form', input, said, go)
  root.noValidate = true
  const tell = ({ why, busy }: Told) => {
    said.textContent = why ? troubleWords(why) : ''
    input.setAttribute('aria-invalid', String(why !== null && why !== 'lost' && why !== 'away'))
    root.setAttribute('aria-busy', String(busy))
    go.disabled = busy
    input.readOnly = busy
  }
  root.addEventListener('submit', (event) => {
    event.preventDefault()
    if (go.disabled) return
    tell({ why: null, busy: true })
    void send(input.value).then((why) => {
      tell({ why, busy: false })
      if (why) input.focus({ preventScroll: true })
    })
  })
  return root
}
const quiet = (label: string, press: () => void) => button('plain', null, press, label)

function address(step: Extract<Step, { at: 'email' | 'admin' }>, { go, guest }: Doing): Shown {
  const admin = step.at === 'admin'
  const name = admin
    ? t('Admin email', 'Email ng admin', 'Email dell’amministratore')
    : t('Email', 'Email', 'Email')
  const input = field(name, {
    ...{ type: 'email', name: 'email', autocomplete: 'email', inputMode: 'email' },
    ...{ enterKeyHint: 'send', placeholder: name, value: step.email, maxLength: 254 },
  })
  const send = form(input, t('Send code', 'Magpadala ng code', 'Invia il codice'), async (value) => {
    const email = value.trim()
    if (!ADDRESS.test(email)) return 'address'
    const answer = await sendCode(email)
    if (!answer.done) return answer.why
    go({ at: 'code', email, from: step.at, sent: Date.now() }, 1)
    return null
  })
  const other = admin
    ? quiet(notNow(), guest)
    : quiet(t('Continue as guest', 'Magpatuloy bilang guest', 'Continua come ospite'), () =>
        go({ at: 'admin', email: '' }, 1),
      )
  return {
    title: admin ? t('Are you the admin?', 'Ikaw ba ang admin?', 'Sei l’amministratore?') : signInName(),
    body: el(
      'div',
      'account-step',
      !admin &&
        el(
          'p',
          '',
          t(
            'Your dishes and your week, on every device. Free.',
            'Ang mga putahe at linggo mo, sa bawat device. Libre.',
            'I tuoi piatti e la tua settimana, su ogni dispositivo. Gratis.',
          ),
        ),
      send,
      other,
    ),
    field: input,
    dispose() {},
  }
}
function code(step: Extract<Step, { at: 'code' }>, { kitchen, go }: Doing): Shown {
  const name = t('Code', 'Code', 'Codice')
  const input = field(name, {
    ...{ type: 'text', name: 'code', autocomplete: 'one-time-code', inputMode: 'numeric' },
    ...{ enterKeyHint: 'go', placeholder: name, maxLength: 14 },
  })
  input.classList.add('account-code')
  const send = form(input, signInName(), async (value) => {
    // A code copied from a mail often brings a space along.
    const digits = value.replace(/\s/g, '')
    if (!CODE.test(digits)) return 'wrong'
    const answer = await enter(kitchen, step.email, digits)
    if (!answer.done) return answer.why
    startAgain('#/profile')
    return null
  })
  const status = el('p', 'account-said')
  status.setAttribute('role', 'status')
  const again = quiet(t('Send again', 'Ipadala muli', 'Invia di nuovo'), async () => {
    again.disabled = true
    const answer = await sendCode(step.email)
    if (answer.done) return go({ ...step, sent: Date.now() }, 0)
    status.textContent = troubleWords(answer.why)
    again.disabled = false
  })
  again.disabled = true
  const timer = window.setTimeout(
    () => {
      again.disabled = false
    },
    Math.max(0, step.sent + AGAIN - Date.now()),
  )
  const sent = fill(
    t(
      'We sent it to {email}. It can take a minute.',
      'Ipinadala namin ito sa {email}. Maaaring tumagal ng isang minuto.',
      'L’abbiamo inviato a {email}. Può volerci un minuto.',
    ),
    { email: step.email },
  )
  return {
    title: t('Enter the code', 'Ilagay ang code', 'Inserisci il codice'),
    body: el(
      'div',
      'account-step',
      el('p', '', sent),
      send,
      status,
      el(
        'div',
        'account-others',
        again,
        quiet(t('Other email', 'Ibang email', 'Altra email'), () =>
          go({ at: step.from, email: step.email }, -1),
        ),
      ),
    ),
    field: input,
    dispose: () => clearTimeout(timer),
  }
}
export const shown = (step: Step, doing: Doing) =>
  step.at === 'code' ? code(step, doing) : address(step, doing)
