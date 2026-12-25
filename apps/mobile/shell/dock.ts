import { ArrowUp, Plus } from '../icons.ts'
import { button, el, icon, t } from '../ui.ts'
import { glass } from './material.ts'
import { type Tab, tabRow } from './tabs.ts'

/** What the field and the plus do on the page they sit on. */
export type Ask = { ask(text: string): void; more(): void }
const LONGEST = 300

/**
 * The foot of every tab page: a field for asking Kucino, and the tabs under it. There is no
 * bar. The page melts into a soft blur behind both.
 */
export function dock(current: Tab, { ask, more }: Ask) {
  const field = el('input', '')
  field.type = 'text'
  field.maxLength = LONGEST
  field.autocomplete = 'off'
  field.enterKeyHint = 'send'
  field.placeholder = t('Ask Kucino…', 'Tanungin si Kucino…', 'Chiedi a Kucino…')
  field.setAttribute(
    'aria-label',
    t('Tell Kucino what you need', 'Sabihin sa Kucino ang kailangan mo', 'Di’ a Kucino cosa ti serve'),
  )
  const plus = button(
    'circle ask-more',
    t('Set budget, people and meal', 'Itakda ang badyet, tao at kainan', 'Imposta budget, persone e pasto'),
    more,
    icon(Plus, 20),
  )
  // The arrow is there only while there is something to send.
  const go = button('circle send', t('Send', 'Ipadala', 'Invia'), () => submit(), icon(ArrowUp, 19))
  go.disabled = true
  const form = glass(el('form', 'ask', plus, field, go))
  const veil = el('span', 'veil')
  veil.setAttribute('aria-hidden', 'true')
  const root = el('div', 'dock', veil, form, tabRow(current))
  function submit() {
    const text = field.value.trim()
    if (!text) return
    field.value = ''
    go.disabled = true
    // Puts the keyboard away, so the answer is not hidden behind it.
    field.blur()
    ask(text)
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    submit()
  })
  field.addEventListener('input', () => {
    go.disabled = !field.value.trim()
  })
  // The keyboard shrinks what can be seen, not the page, so the field is lifted by what it hides.
  const view = window.visualViewport
  const lift = () => {
    if (!view) return
    // A page that has gone takes its listeners with it.
    if (!root.isConnected) return dispose()
    const hidden = Math.max(0, window.innerHeight - view.height - view.offsetTop)
    root.style.setProperty('--keyboard', `${hidden}px`)
    root.classList.toggle('typing', hidden > 0)
  }
  function dispose() {
    view?.removeEventListener('resize', lift)
    view?.removeEventListener('scroll', lift)
  }
  view?.addEventListener('resize', lift)
  view?.addEventListener('scroll', lift)
  return {
    root,
    ask(text: string) {
      field.value = text
      submit()
    },
    dispose,
  }
}
