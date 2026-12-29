import { el } from './dom.ts'
import { field } from './fields.ts'
import { shaped } from './setup.ts'

/** Closed until it is asked for: the code that seats the owner, the first time or with a new phone. */
export function firstTime() {
  const setup = field('Set-up code', 'text', {
    autocomplete: 'off',
    spellcheck: false,
    maxLength: 20,
    placeholder: 'XXXX-XXXX-XXXX',
  })
  setup.input.setAttribute('autocapitalize', 'characters')
  setup.input.classList.add('setup')
  setup.input.addEventListener('input', () => {
    setup.input.value = shaped(setup.input.value)
  })
  const about = el('p', 'quiet', 'From the database, as the set-up steps say. It works once, for 30 minutes.')
  const node = el(
    'details',
    'first',
    el('summary', '', 'First time, or a new phone?'),
    el('div', 'first-body', setup.node, about),
  )
  // Closed again, nothing of it is sent.
  return { node, code: () => (node.open ? setup.input.value : '') }
}
