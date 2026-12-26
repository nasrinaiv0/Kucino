import { ArrowUp, Plus } from '../icons.ts'
import { button, el, icon, t } from '../ui.ts'
import { glass } from './material.ts'
import { glyphOf, type Tab, tabRow } from './tabs.ts'

/** What the field and the plus do on the page they sit on. */
export type Ask = { ask(text: string): void; more(): void }
const LONGEST = 300

/**
 * The foot of every tab page, as on iOS: the tabs float on one piece of glass and the page
 * runs on under it to the edge of the screen. Scrolling down folds them into a round button
 * (shell/chrome.ts). The planner's page also gets the field for talking to Kucino, and no
 * other page does.
 */
type Foot = { root: HTMLElement }
type Composer = Foot & { ask(text: string): void; dispose(): void }
export function dock(current: Tab): Foot
export function dock(current: Tab, composer: Ask): Composer
export function dock(current: Tab, composer?: Ask): Foot | Composer {
  if (!composer) {
    // Only for a finger or a mouse: to everyone else the tabs never went away.
    const folded = glass(el('button', 'fold', glyphOf(current)))
    folded.type = 'button'
    folded.tabIndex = -1
    folded.setAttribute('aria-hidden', 'true')
    return { root: el('div', 'dock', el('div', 'seat', glass(tabRow(current)), folded)) }
  }
  const { ask, more } = composer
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
  const root = el('div', 'dock composing', form, el('div', 'seat', glass(tabRow(current))))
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
